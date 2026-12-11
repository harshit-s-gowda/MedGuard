#!/bin/bash
# Free Deployment Script for Attendance Tracker
# Uses GitHub Pages (frontend) and Render Free Plan (backend)

set -e

echo "🚀 Attendance Tracker Deployment Script"
echo "========================================"

# Check if git is configured
if ! git remote get-url origin &>/dev/null; then
    echo "❌ Please configure git remote first"
    exit 1
fi

echo ""
echo "📋 Step 1: Frontend Deployment (GitHub Pages)"
echo "--------------------------------------------"
echo "1. Go to your GitHub repository Settings"
echo "2. Navigate to Pages section"
echo "3. Set Source: 'main' branch / '/attendance-tracker/frontend/dist' folder"
echo "4. Or enable GitHub Actions deployment workflow"
echo ""
echo "Frontend will be available at: https://yourusername.github.io/MedGuard/"

echo ""
echo "📋 Step 2: Backend Deployment (Render - Free Tier)"
echo "----------------------------------------------------"
echo "1. Go to https://render.com and sign up (free plan available)"
echo "2. Create a new Web Service"
echo "3. Connect your GitHub repository: "harshit-s-gowda/MedGuard"
echo "4. Set the following:"
echo "   - Build Command: cd attendance-tracker/backend && npm install && npm run prisma:push"
echo "   - Start Command: cd attendance-tracker/backend && npm start"
echo "   - Environment: Node"
echo "   - Node Version: 20"
echo ""
echo "5. Environment Variables (add in Render dashboard):"
echo "   - DATABASE_URL = file:./dev.db"
echo "   - JWT_SECRET = (generate a random 32+ char string)"
echo "   - NODE_ENV = production"
echo "   - FRONTEND_URL = https://yourusername.github.io/MedGuard/"
echo ""
echo "Backend will be available at: https://attendance-tracker.onrender.com (or similar)"

echo ""
echo "📋 Step 3: Update Frontend Configuration"
echo "-----------------------------------------"
echo "Update attendance-tracker/frontend/.env.production:"
echo "   VITE_API_URL=https://attendance-tracker-backend.onrender.com"
echo ""
echo "Then commit and push to trigger the GitHub Actions workflow:"
git add attendance-tracker/frontend/.env.production
git commit -m "Configure production API URL"
git push origin main

echo ""
echo "✅ Deployment complete!"
echo "Your attendance tracker app will be live at:"
echo "  Frontend: https://yourusername.github.io/MedGuard/"
echo "  Backend:  https://attendance-tracker-backend.onrender.com"
echo ""
echo "Demo credentials:"
echo "  Admin: admin / admin123"
echo "  Teacher: teacher / teacher123"
echo "  Students: 2024001-2024005 / password123"