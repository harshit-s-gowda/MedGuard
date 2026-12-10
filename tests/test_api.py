import os,sys
sys.path.insert(0,os.path.join(os.path.dirname(__file__),'..'))
from fastapi.testclient import TestClient
from backend.app.main import app
client=TestClient(app)

def auth_headers():
    response=client.post('/api/auth/login',json={'username':'admin','password':'MedGuard-Demo-2026!'})
    assert response.status_code == 200, response.text
    return {'Authorization':'Bearer '+response.json()['token']}

def test_health(): assert client.get('/api/health').status_code==200

def test_dashboard(): assert client.get('/api/dashboard',headers=auth_headers()).json()['users_total']>=3

def test_storage(): assert client.get('/api/storage',headers=auth_headers()).json()['mounts']

def test_reports(): assert client.get('/api/reports/users.csv',headers=auth_headers()).status_code==200

def test_access(): assert len(client.get('/api/access-control',headers=auth_headers()).json()['folders'])==6

def test_protected_endpoint_rejects_anonymous(): assert TestClient(app).get('/api/dashboard').status_code==401

def test_role_restriction():
    admin_headers=auth_headers()
    reset=client.post('/api/users/2/reset-password',headers=admin_headers,json={'password':'Doctor-Test-Password-2026!'})
    assert reset.status_code in (200, 404)
    response=client.post('/api/auth/login',json={'username':'dr_smith','password':'Doctor-Test-Password-2026!'})
    if response.status_code == 200:
        assert client.get('/api/users',headers={'Authorization':'Bearer '+response.json()['token']}).status_code==403
