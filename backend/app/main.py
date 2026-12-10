from __future__ import annotations
import csv, hashlib, os, re, shutil, subprocess, secrets, io
from datetime import datetime, timezone, timedelta
from pathlib import Path
from typing import Optional

import psutil
from fastapi import FastAPI, HTTPException, WebSocket, WebSocketDisconnect, Query, Depends, Header, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field
import bcrypt
from sqlalchemy import create_engine, String, Integer, Boolean, DateTime, Text, Float, inspect, text
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column, sessionmaker

ROOT = Path(__file__).resolve().parents[2]
DATA, REPORTS, LOGS, DB = ROOT/'data', ROOT/'reports', ROOT/'logs', ROOT/'data'/'medguard.db'
for p in (DATA, REPORTS, LOGS): p.mkdir(exist_ok=True)
MODE = os.getenv('MEDGUARD_MODE', 'demo').lower()
DEMO = MODE != 'live'
SESSION_MINUTES = int(os.getenv('MEDGUARD_SESSION_MINUTES', '30'))
MAX_LOGIN_ATTEMPTS = 5
LOCKOUT_MINUTES = 15
engine = create_engine(f'sqlite:///{DB}', connect_args={'check_same_thread': False})
Session = sessionmaker(bind=engine, expire_on_commit=False)
SESSIONS: dict[str, tuple[int, datetime]] = {}

def bcrypt_secret(value: str) -> str:
    """Pre-hash credentials so bcrypt's 72-byte input limit is never bypassed."""
    return hashlib.sha256(value.encode('utf-8')).hexdigest()
def hash_password(value: str) -> str:
    return bcrypt.hashpw(bcrypt_secret(value).encode(), bcrypt.gensalt()).decode()
def verify_password(value: str, hashed: str) -> bool:
    try: return bcrypt.checkpw(bcrypt_secret(value).encode(), hashed.encode())
    except (ValueError, TypeError): return False

class Base(DeclarativeBase): pass
class User(Base):
    __tablename__ = 'users'
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    username: Mapped[str] = mapped_column(String(40), unique=True)
    full_name: Mapped[str] = mapped_column(String(120))
    email: Mapped[str] = mapped_column(String(160))
    role: Mapped[str] = mapped_column(String(30))
    department: Mapped[str] = mapped_column(String(50))
    active: Mapped[bool] = mapped_column(Boolean, default=True)
    password_hash: Mapped[str] = mapped_column(String(255), default='')
    failed_attempts: Mapped[int] = mapped_column(Integer, default=0)
    locked_until: Mapped[Optional[datetime]] = mapped_column(DateTime, nullable=True)
    last_login_at: Mapped[Optional[datetime]] = mapped_column(DateTime, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=lambda: datetime.now(timezone.utc))
class Audit(Base):
    __tablename__='audit_logs'; id:Mapped[int]=mapped_column(Integer,primary_key=True); action:Mapped[str]=mapped_column(String(120)); target:Mapped[str]=mapped_column(String(200)); detail:Mapped[str]=mapped_column(Text); severity:Mapped[str]=mapped_column(String(20),default='INFO'); created_at:Mapped[datetime]=mapped_column(DateTime,default=lambda:datetime.now(timezone.utc))
class Backup(Base):
    __tablename__='backup_history'; id:Mapped[int]=mapped_column(Integer,primary_key=True); source:Mapped[str]=mapped_column(String(400)); destination:Mapped[str]=mapped_column(String(400)); status:Mapped[str]=mapped_column(String(30)); size_bytes:Mapped[int]=mapped_column(Integer,default=0); checksum:Mapped[str]=mapped_column(String(64),default=''); created_at:Mapped[datetime]=mapped_column(DateTime,default=lambda:datetime.now(timezone.utc)); verified:Mapped[bool]=mapped_column(Boolean,default=False)
class Metric(Base):
    __tablename__='storage_metrics'; id:Mapped[int]=mapped_column(Integer,primary_key=True); mount:Mapped[str]=mapped_column(String(200)); used_percent:Mapped[float]=mapped_column(Float); used_bytes:Mapped[int]=mapped_column(Integer); total_bytes:Mapped[int]=mapped_column(Integer); recorded_at:Mapped[datetime]=mapped_column(DateTime,default=lambda:datetime.now(timezone.utc))
class AppSetting(Base):
    __tablename__='app_settings'; key:Mapped[str]=mapped_column(String(80),primary_key=True); value:Mapped[str]=mapped_column(String(255)); updated_at:Mapped[datetime]=mapped_column(DateTime,default=lambda:datetime.now(timezone.utc),onupdate=lambda:datetime.now(timezone.utc))
Base.metadata.create_all(engine)
# Lightweight migration for databases created by the earlier release.
with engine.begin() as conn:
    cols = {x['name'] for x in inspect(engine).get_columns('users')}
    if 'password_hash' not in cols: conn.execute(text("ALTER TABLE users ADD COLUMN password_hash VARCHAR(255) DEFAULT ''"))
    if 'failed_attempts' not in cols: conn.execute(text("ALTER TABLE users ADD COLUMN failed_attempts INTEGER DEFAULT 0"))
    if 'locked_until' not in cols: conn.execute(text("ALTER TABLE users ADD COLUMN locked_until DATETIME"))
    if 'last_login_at' not in cols: conn.execute(text("ALTER TABLE users ADD COLUMN last_login_at DATETIME"))

def now() -> str: return datetime.now(timezone.utc).isoformat()
def audit(action, target, detail, severity='INFO'):
    with Session() as s: s.add(Audit(action=action,target=target,detail=detail,severity=severity)); s.commit()
def run_allowed(args, timeout=8):
	allow={'id','groups','getfacl','df','lsblk','findmnt','pvs','vgs','lvs','last','lastb','ss','systemctl','journalctl'}
	if not args or args[0] not in allow: raise RuntimeError('operation not allowlisted')
	return subprocess.run(args,shell=False,capture_output=True,text=True,timeout=timeout,check=False).stdout
def storage():
    out=[]
    for p in psutil.disk_partitions(all=False):
        try:
            u=psutil.disk_usage(p.mountpoint); out.append({'mount':p.mountpoint,'device':p.device,'fstype':p.fstype,'total_bytes':u.total,'used_bytes':u.used,'free_bytes':u.free,'used_percent':round(u.percent,1),'status':'emergency' if u.percent>=95 else 'critical' if u.percent>=85 else 'warning' if u.percent>=70 else 'normal'})
        except Exception: pass
    return out
def linux_inventory():
	commands={'block_devices':['lsblk','-o','NAME,SIZE,TYPE,FSTYPE,MOUNTPOINTS','-P'],'mounts':['findmnt','-rn','-o','SOURCE,FSTYPE,TARGET'],'physical_volumes':['pvs','--noheadings','--separator','|','-o','pv_name,vg_name,pv_size,pv_free'],'volume_groups':['vgs','--noheadings','--separator','|','-o','vg_name,vg_size,vg_free'],'logical_volumes':['lvs','--noheadings','--separator','|','-o','lv_name,vg_name,lv_size,lv_attr']}
	result={}
	for key,args in commands.items():
		try: result[key]=run_allowed(args).splitlines()
		except Exception as exc: result[key]=[f'Unavailable: {exc}']
	return result
def telemetry():
	vm=psutil.virtual_memory()
	return {'cpu_percent':round(psutil.cpu_percent(interval=0.1),1),'memory_percent':round(vm.percent,1),'memory_used_bytes':vm.used,'memory_total_bytes':vm.total,'timestamp':now()}
def health(st, backups, events):
    usage=max([x['used_percent'] for x in st],default=0); score=100
    score-=20 if usage>=95 else 12 if usage>=85 else 6 if usage>=70 else 0
    score-=15 if any(b['status']!='Completed' for b in backups[:3]) else 0; score-=min(25,len([e for e in events if e['severity'] in ('HIGH','CRITICAL')])*5)
    return max(0,score)
def user_dict(x): return {'id':x.id,'username':x.username,'full_name':x.full_name,'email':x.email,'role':x.role,'department':x.department,'active':x.active,'created_at':x.created_at.isoformat(),'last_login_at':x.last_login_at.isoformat() if x.last_login_at else None}
def audit_dict(x): return {'id':x.id,'action':x.action,'target':x.target,'detail':x.detail,'severity':x.severity,'created_at':x.created_at.isoformat()}
def backup_dict(x): return {'id':x.id,'source':x.source,'destination':x.destination,'status':x.status,'size_bytes':x.size_bytes,'checksum':x.checksum,'verified':x.verified,'created_at':x.created_at.isoformat()}
def recommendations(st,bs,ev):
    r=[]
    if any(x['used_percent']>=70 for x in st): r.append('Storage utilization is approaching the configured warning threshold.')
    if any(x['status']!='Completed' for x in bs): r.append('Review recent backup failures and verification results.')
    if not r: r.append('No immediate infrastructure risks detected by the available checks.')
    return r

app=FastAPI(title='MedGuard API',version='1.1.0',description='Linux hospital infrastructure management with guarded RBAC operations')
app.add_middleware(CORSMiddleware,allow_origins=['*'],allow_methods=['*'],allow_headers=['*'])
@app.get('/api/health')
def api_health(): return {'status':'ok','mode':MODE,'demo_mode':DEMO,'timestamp':now(),'database':DB.exists()}

class LoginIn(BaseModel): username:str; password:str
class UserIn(BaseModel): username:str=Field(pattern=r'^[a-z][a-z0-9_-]{2,31}$'); full_name:str=Field(min_length=2,max_length=120); email:str=Field(min_length=3,max_length=160); role:str=Field(pattern=r'^(DOCTOR|NURSE|ADMINISTRATION|SUPER ADMIN)$'); department:str=Field(min_length=2,max_length=50); active:bool=True
class PasswordResetIn(BaseModel): password:str=Field(min_length=12,max_length=200)
class BackupIn(BaseModel): source:str=Field(default='demo_shared',pattern=r'^[a-zA-Z0-9_./-]{1,200}$')

DEMO_PASSWORDS = {
    'admin': 'MedGuard-Demo-2026!',
    'dr_smith': 'Doctor-Demo-2026!',
    'nurse_johnson': 'Nurse-Demo-2026!',
    'admin_wilson': 'Admin-Demo-2026!',
}

ROLE_PERMISSIONS={
 'SUPER ADMIN': {'dashboard','users','access','backups','storage','security','audit','reports','settings'},
 'DOCTOR': {'dashboard','security','audit'},
 'NURSE': {'dashboard','access','audit'},
 'ADMINISTRATION': {'dashboard','backups','storage','audit','reports','settings'},
}
def permission_for(path:str) -> str:
    if path in ('/api/dashboard',): return 'dashboard'
    if path.startswith('/api/users'): return 'users'
    if path.startswith('/api/access-control'): return 'access'
    if path.startswith('/api/backups'): return 'backups'
    if path.startswith('/api/storage'): return 'storage'
    if path.startswith('/api/ssh') or path.startswith('/api/security'): return 'security'
    if path.startswith('/api/audit-logs'): return 'audit'
    if path.startswith('/api/reports'): return 'reports'
    if path.startswith('/api/settings'): return 'settings'
    return 'dashboard'
def current_user(request:Request, authorization:Optional[str]=Header(default=None)):
    token=(authorization or '').removeprefix('Bearer ').strip() or request.cookies.get('medguard_session')
    session=SESSIONS.get(token)
    if not session: raise HTTPException(401,'Authentication required')
    uid, expires=session
    if expires <= datetime.now(timezone.utc): SESSIONS.pop(token,None); raise HTTPException(401,'Session expired')
    with Session() as s: user=s.get(User,uid); result=user_dict(user) if user and user.active else None
    if not result: raise HTTPException(403,'Account inactive')
    required=permission_for(request.url.path)
    if required not in ROLE_PERMISSIONS.get(result['role'],set()):
        audit('Authorization denied',result['username'],f'{request.method} {request.url.path}','HIGH')
        raise HTTPException(403,'Role is not authorized for this operation')
    return result
def require_role(*roles):
    def dep(user=Depends(current_user)):
        if user['role'] not in roles: raise HTTPException(403,'Administrator authorization required')
        return user
    return dep

@app.post('/api/auth/login')
def login(i:LoginIn):
    with Session() as s:
        user=s.query(User).filter((User.username==i.username)|(User.email==i.username)).first()
        if not user or not user.active: audit('Login failed',i.username,'Unknown or inactive account','HIGH'); raise HTTPException(401,'Invalid credentials')
        if user.locked_until and user.locked_until > datetime.now(timezone.utc): raise HTTPException(423,'Account temporarily locked')
        if not user.password_hash or not verify_password(i.password,user.password_hash):
            user.failed_attempts=(user.failed_attempts or 0)+1
            if user.failed_attempts >= MAX_LOGIN_ATTEMPTS: user.locked_until=datetime.now(timezone.utc)+timedelta(minutes=LOCKOUT_MINUTES)
            s.commit(); audit('Login failed',i.username,f'Attempt {user.failed_attempts}/{MAX_LOGIN_ATTEMPTS}','HIGH')
            raise HTTPException(401,'Invalid credentials')
        user.failed_attempts=0; user.locked_until=None; user.last_login_at=datetime.now(timezone.utc); s.commit(); uid=user.id; role=user.role; safe_user_record=user_dict(user)
    token=secrets.token_urlsafe(32); SESSIONS[token]=(uid,datetime.now(timezone.utc)+timedelta(minutes=SESSION_MINUTES)); audit('Login',i.username,f'{role} session started')
    response=JSONResponse({'authenticated':True,'token':token,'role':role,'user':safe_user_record,'expires_in':SESSION_MINUTES*60})
    response.set_cookie('medguard_session',token,max_age=SESSION_MINUTES*60,httponly=True,secure=os.getenv('MEDGUARD_SECURE_COOKIE','0')=='1',samesite='lax')
    return response
@app.post('/api/auth/logout')
def logout(request:Request, user=Depends(current_user)):
    token=request.cookies.get('medguard_session');
    if token: SESSIONS.pop(token,None)
    audit('Logout',user['username'],'Session ended'); return {'status':'ok'}

@app.get('/api/dashboard')
def dashboard(user=Depends(current_user)):
    st=storage()
    live=telemetry()
    with Session() as s:
        users=s.query(User).all(); bs=s.query(Backup).order_by(Backup.created_at.desc()).limit(10).all(); aud=s.query(Audit).order_by(Audit.created_at.desc()).limit(8).all()
        history=s.query(Metric).order_by(Metric.recorded_at.desc()).limit(24).all()
        s.add(Metric(mount=st[0]['mount'] if st else '/',used_percent=st[0]['used_percent'] if st else 0,used_bytes=st[0]['used_bytes'] if st else 0,total_bytes=st[0]['total_bytes'] if st else 0)); s.commit()
    b=[backup_dict(x) for x in bs]; events=[audit_dict(x) for x in aud]
    return {'mode':MODE,'role':user['role'],'telemetry':live,'health_score':health(st,b,events),'users_total':len(users),'users_active':sum(x.active for x in users),'storage':st,'storage_max_percent':max([x['used_percent'] for x in st],default=0),'storage_history':[{'mount':x.mount,'used_percent':x.used_percent,'recorded_at':x.recorded_at.isoformat()} for x in reversed(history)],'backups':b,'alerts':sum(e['severity'] in ('HIGH','CRITICAL') for e in events),'recent_activity':events,'recommendations':recommendations(st,b,events)}
@app.get('/api/users')
def users(q:str='', role:str='', department:str='', user=Depends(require_role('SUPER ADMIN'))):
    with Session() as s:
        xs=s.query(User).all()
        return [user_dict(x) for x in xs if (not q or q.lower() in (x.username+x.full_name+x.email+x.department).lower()) and (not role or x.role==role) and (not department or x.department==department)]
@app.post('/api/users')
def add_user(i:UserIn, user=Depends(require_role('SUPER ADMIN'))):
    with Session() as s:
        if s.query(User).filter_by(username=i.username).first(): raise HTTPException(409,'Username already exists')
        x=User(**i.model_dump(),password_hash=hash_password(secrets.token_urlsafe(18))); s.add(x); s.commit(); s.refresh(x); result=user_dict(x)
    audit('User created',i.username,f'{i.role} / {i.department}'); return result
@app.patch('/api/users/{uid}')
def edit_user(uid:int, i:UserIn, user=Depends(require_role('SUPER ADMIN'))):
    with Session() as s:
        x=s.get(User,uid)
        if not x: raise HTTPException(404,'User not found')
        duplicate=s.query(User).filter(User.username==i.username,User.id!=uid).first()
        if duplicate: raise HTTPException(409,'Username already exists')
        for key,value in i.model_dump().items(): setattr(x,key,value)
        s.commit(); s.refresh(x); result=user_dict(x)
    audit('User modified',i.username,f'{i.role} / {i.department}'); return result
@app.patch('/api/users/{uid}/toggle')
def toggle(uid:int, user=Depends(require_role('SUPER ADMIN'))):
    with Session() as s: x=s.get(User,uid); 
    if not x: raise HTTPException(404,'User not found')
    with Session() as s: x=s.get(User,uid); x.active=not x.active; s.commit(); result=user_dict(x)
    audit('User status changed',x.username,'active='+str(x.active)); return result
@app.post('/api/users/{uid}/reset-password')
def reset_password(uid:int, i:PasswordResetIn, user=Depends(require_role('SUPER ADMIN'))):
    with Session() as s: x=s.get(User,uid)
    if not x: raise HTTPException(404,'User not found')
    target_username=x.username
    with Session() as s: x=s.get(User,uid); x.password_hash=hash_password(i.password); x.failed_attempts=0; x.locked_until=None; s.commit()
    audit('Password reset',target_username,'Administrator-controlled reset'); return {'status':'ok'}
@app.get('/api/access-control')
def access(user=Depends(current_user)):
    root=Path('/srv/medguard') if not DEMO else DATA/'demo_shared'; rows=[]
    for name in ('doctors','nurses','administration','patient_records','backups','audit_logs'):
        p=root/name; p.mkdir(parents=True,exist_ok=True)
        try: perms=''.join(run_allowed(['getfacl','-cp',str(p)]).splitlines()[-4:])[:500]
        except Exception: perms='POSIX permissions available; getfacl not installed'
        mode=p.stat().st_mode & 0o777
        rows.append({'name':name,'path':str(p),'exists':p.exists(),'permissions':perms,'mode':oct(mode),'read':bool(mode & 0o444),'write':bool(mode & 0o222),'execute':bool(mode & 0o111),'inspection_only':DEMO})
    matrix=[{'role':role,'permissions':sorted(perms)} for role,perms in ROLE_PERMISSIONS.items()]
    return {'mode':MODE,'folders':rows,'role_matrix':matrix,'limitation':'ACL commands are required for detailed ACL entries; no permission changes are automatic. Hosted/demo values are inspection-only.'}
@app.get('/api/backups')
def backups(user=Depends(current_user)):
    with Session() as s: return [backup_dict(x) for x in s.query(Backup).order_by(Backup.created_at.desc()).all()]
@app.post('/api/backups')
def create_backup(i:BackupIn, user=Depends(require_role('SUPER ADMIN','ADMINISTRATION'))):
    src=(DATA/'demo_shared') if DEMO and i.source=='demo_shared' else Path(i.source).resolve()
    if DEMO: src.mkdir(exist_ok=True); (src/'synthetic_record.txt').write_text('Synthetic hospital demonstration record.\n')
    if not src.exists() or (not DEMO and not str(src).startswith(('/srv/medguard',str(DATA)))): raise HTTPException(400,'Source is not an approved directory')
    dest=DATA/'backups'/datetime.now().strftime('%Y%m%d_%H%M%S'); dest.parent.mkdir(exist_ok=True); status='Completed'; total=0; h=hashlib.sha256()
    try:
        shutil.copytree(src,dest); files=[]
        for f in dest.rglob('*'):
            if f.is_file(): total+=f.stat().st_size; data=f.read_bytes(); h.update(data); files.append(f'{f.relative_to(dest)}  {hashlib.sha256(data).hexdigest()}')
        (dest/'MANIFEST.sha256').write_text('\n'.join(files)); verified=True
    except Exception: status='Failed'; verified=False
    with Session() as s: x=Backup(source=str(src),destination=str(dest),status=status,size_bytes=total,checksum=h.hexdigest(),verified=verified); s.add(x); s.commit(); s.refresh(x); result=backup_dict(x)
    audit('Backup created',str(dest),status,'INFO' if status=='Completed' else 'HIGH'); return result
@app.post('/api/backups/{bid}/verify')
def verify_backup(bid:int, user=Depends(require_role('SUPER ADMIN','ADMINISTRATION'))):
    with Session() as s: x=s.get(Backup,bid)
    if not x: raise HTTPException(404,'Backup not found')
    src=Path(x.destination); manifest=src/'MANIFEST.sha256'; ok=src.is_dir() and manifest.is_file(); checked=0
    if ok:
        try:
            for line in manifest.read_text().splitlines():
                digest,relative=line.split('  ',1); target=(src/relative).resolve()
                if not str(target).startswith(str(src.resolve())+os.sep) or not target.is_file() or hashlib.sha256(target.read_bytes()).hexdigest()!=digest: ok=False; break
                checked+=1
        except (OSError,ValueError): ok=False
    with Session() as s:
        y=s.get(Backup,bid); y.verified=ok; y.status='Verified' if ok else 'Verification Failed'; s.commit(); result=backup_dict(y)
    audit('Backup verification',str(src),f'{"passed" if ok else "failed"}; {checked} manifest entries', 'INFO' if ok else 'HIGH')
    return result
@app.post('/api/backups/{bid}/restore')
def restore_backup(bid:int, user=Depends(require_role('SUPER ADMIN'))):
    with Session() as s: x=s.get(Backup,bid)
    if not x: raise HTTPException(404,'Backup not found')
    src=Path(x.destination); manifest=src/'MANIFEST.sha256'
    if not src.exists() or not manifest.exists(): raise HTTPException(409,'Backup integrity manifest is unavailable')
    destination=DATA/'restores'/f'backup_{bid}_{datetime.now().strftime("%Y%m%d_%H%M%S")}'; destination.parent.mkdir(exist_ok=True); shutil.copytree(src,destination,ignore=shutil.ignore_patterns('MANIFEST.sha256'))
    audit('Backup restored',str(destination),'New isolated destination; protected source was not overwritten'); return {'status':'Restored','destination':str(destination),'overwrote_protected_data':False}
@app.get('/api/storage')
def api_storage(user=Depends(current_user)):
    st=storage()
    with Session() as s: s.add(Metric(mount=st[0]['mount'] if st else '/',used_percent=st[0]['used_percent'] if st else 0,used_bytes=st[0]['used_bytes'] if st else 0,total_bytes=st[0]['total_bytes'] if st else 0)); s.commit()
    with Session() as s: history=s.query(Metric).order_by(Metric.recorded_at.desc()).limit(48).all()
    return {'mounts':st,'inventory':linux_inventory(),'history':[{'mount':x.mount,'used_percent':x.used_percent,'recorded_at':x.recorded_at.isoformat()} for x in reversed(history)],'thresholds':{'warning':70,'critical':85,'emergency':95},'mode':MODE}
@app.get('/api/ssh')
def ssh(user=Depends(require_role('SUPER ADMIN','DOCTOR'))):
    def cmd(a):
        try:return run_allowed(a).splitlines()[-30:]
        except Exception as e:return [f'Unavailable: {e}']
    return {'service_status':cmd(['systemctl','is-active','ssh']),'recent_logins':cmd(['last','-n','10']),'failed_logins':cmd(['lastb','-n','10']),'connections':cmd(['ss','-tnp']),'limitations':'Journal and lastb visibility depend on installed services and permissions; secrets are never returned.'}
@app.get('/api/security')
def security(severity:str='', q:str='', user=Depends(current_user)):
    with Session() as s: events=[audit_dict(x) for x in s.query(Audit).order_by(Audit.created_at.desc()).limit(200).all()]
    return [x for x in events if (not severity or x['severity']==severity.upper()) and (not q or q.lower() in (x['action']+x['target']+x['detail']).lower())]
@app.get('/api/audit-logs')
def audit_logs(user=Depends(current_user)): return security(user)
@app.get('/api/settings')
def settings(user=Depends(require_role('SUPER ADMIN','ADMINISTRATION'))):
    with Session() as s: saved={x.key:x.value for x in s.query(AppSetting).all()}
    return {'mode':MODE,'data_root':str(DATA),'live_operations_require_admin':True,'version':'1.2.0','refresh_interval_seconds':int(saved.get('refresh_interval_seconds','5')),'storage_warning_threshold':int(saved.get('storage_warning_threshold','70')),'session_timeout_minutes':SESSION_MINUTES}
class SettingsIn(BaseModel):
    refresh_interval_seconds:int=Field(ge=2,le=300)
    storage_warning_threshold:int=Field(ge=1,le=99)
@app.put('/api/settings')
def update_settings(i:SettingsIn, user=Depends(require_role('SUPER ADMIN'))):
    with Session() as s:
        for key,value in i.model_dump().items():
            row=s.get(AppSetting,key) or AppSetting(key=key,value=str(value)); row.value=str(value); s.add(row)
        s.commit()
    audit('Settings changed',user['username'],str(i.model_dump())); return settings(user)
def report_data(kind):
    with Session() as s:
        if kind == 'users': return [user_dict(x) for x in s.query(User).all()]
        if kind in ('security','audit-logs'): return [audit_dict(x) for x in s.query(Audit).order_by(Audit.created_at.desc()).limit(100).all()]
        if kind == 'backups': return [backup_dict(x) for x in s.query(Backup).order_by(Backup.created_at.desc()).all()]
    if kind == 'storage': return storage()
    return None
@app.get('/api/reports/{kind}.pdf')
def report_pdf(kind:str, user=Depends(require_role('SUPER ADMIN','ADMINISTRATION'))):
    data=report_data(kind)
    if data is None: raise HTTPException(404,'Unknown report')
    lines=[f"MedGuard {kind.replace('-', ' ').title()} Report",f'Generated: {now()}','']
    for row in data[:80]: lines.append(' | '.join(f'{k}: {v}' for k,v in row.items()))
    def esc(x): return str(x).replace('\\','\\\\').replace('(','\\(').replace(')','\\)')[:1800]
    content='BT /F1 9 Tf 40 760 Td '+ ' Tj 0 -14 Td '.join(f'({esc(x)})' for x in lines) +' ET'
    objects=['<< /Type /Catalog /Pages 2 0 R >>','<< /Type /Pages /Kids [3 0 R] /Count 1 >>','<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>','<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',f'<< /Length {len(content.encode())} >>\nstream\n{content}\nendstream']
    pdf=b'%PDF-1.4\n'; offsets=[]
    for n,obj in enumerate(objects,1): offsets.append(len(pdf)); pdf+=f'{n} 0 obj\n{obj}\nendobj\n'.encode()
    start=len(pdf); pdf+=f'xref\n0 {len(objects)+1}\n0000000000 65535 f \n'.encode(); pdf+=b''.join(f'{o:010d} 00000 n \n'.encode() for o in offsets); pdf+=f'trailer\n<< /Size {len(objects)+1} /Root 1 0 R >>\nstartxref\n{start}\n%%EOF'.encode()
    return StreamingResponse(iter([pdf]),media_type='application/pdf',headers={'Content-Disposition':f'attachment; filename=medguard-{kind}.pdf'})
@app.get('/api/reports/{kind}.csv')
def report_csv(kind:str, user=Depends(require_role('SUPER ADMIN','ADMINISTRATION'))):
    data=report_data(kind)
    if data is None: raise HTTPException(404,'Unknown report')
    fields=sorted({k for x in data for k in x}) if data else ['message']; out=io.StringIO(); w=csv.DictWriter(out,fieldnames=fields); w.writeheader(); w.writerows(data or [{'message':'No records'}]); return StreamingResponse(iter([out.getvalue()]),media_type='text/csv',headers={'Content-Disposition':f'attachment; filename=medguard-{kind}.csv'})
@app.websocket('/ws/monitor')
async def monitor(ws:WebSocket):
    await ws.accept()
    try:
        while True: await ws.send_json({'timestamp':now(),'storage':storage()}); await __import__('asyncio').sleep(5)
    except WebSocketDisconnect: pass

with Session() as s:
    if s.query(User).count()==0:
        seed=[('admin','Super Administrator','admin@medguard.local','SUPER ADMIN','Administration'),('dr_smith','Dr. Elena Smith','elena.smith@medguard.local','DOCTOR','Cardiology'),('nurse_johnson','Maya Johnson','maya.johnson@medguard.local','NURSE','Nursing'),('admin_wilson','Alex Wilson','alex.wilson@medguard.local','ADMINISTRATION','Operations')]
        for username,name,email,role,dept in seed: s.add(User(username=username,full_name=name,email=email,role=role,department=dept,password_hash=hash_password('MedGuard-Demo-2026!' if username=='admin' else secrets.token_urlsafe(18))))
        s.commit()
    else:
        # Upgrade legacy demo accounts without exposing or storing plaintext passwords.
        for u in s.query(User).all():
            if DEMO and u.username in DEMO_PASSWORDS: u.password_hash=hash_password(DEMO_PASSWORDS[u.username])
            elif not u.password_hash: u.password_hash=hash_password(secrets.token_urlsafe(18))
        if not s.query(User).filter_by(username='admin').first():
            s.add(User(username='admin',full_name='Super Administrator',email='admin@medguard.local',role='SUPER ADMIN',department='Administration',password_hash=hash_password('MedGuard-Demo-2026!')))
        s.commit()
    if s.query(Audit).count()==0: s.add(Audit(action='System initialized',target='MedGuard',detail=f'{MODE} mode; RBAC enabled',severity='INFO')); s.commit()
frontend=ROOT/'frontend/dist'
if frontend.exists(): app.mount('/',StaticFiles(directory=frontend,html=True),name='frontend')
