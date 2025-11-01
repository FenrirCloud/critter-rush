# Complete Deployment Guide - Critter Rush to Twitch

This guide will walk you through every step to get your game live on Twitch.

## 📋 Pre-Deployment Checklist

- [ ] All code is complete
- [ ] Server tested locally
- [ ] Twitch Developer credentials ready
- [ ] Hosting service account ready
- [ ] OBS Studio installed

---

## Step 1: Get Your Twitch Credentials

### 1.1 Create Twitch Application

1. Go to https://dev.twitch.tv/console
2. Sign in with your Twitch account
3. Click **"+ Register Your Application"**
4. Fill in:
   - **Name**: "Critter Rush"
   - **OAuth Redirect URLs**: `https://your-domain.com` (we'll update this later)
   - **Category**: "Game Integration"
5. Click **"Create"**
6. **Save your Client ID**
7. Click on your application name
8. Click **"New Secret"** to generate Client Secret
9. **Copy and save the secret immediately** (shown only once!)

### 1.2 Get Your Twitch User ID

1. Go to https://www.streamweasels.com/support/convert-twitch-username-to-user-id/
2. Enter your Twitch username
3. Copy your User ID (a number like `123456789`)

### 1.3 Generate Webhook Secret

Run this command (or use any random string generator):
```bash
# Windows PowerShell
-join ((65..90) + (97..122) | Get-Random -Count 32 | % {[char]$_})

# Or use online tool: https://randomkeygen.com/
```

Save this secret - you'll need it!

---

## Step 2: Test Locally First

### 2.1 Set Up Environment Variables

Create a `.env` file in your project root:

```env
# Twitch API Credentials
TWITCH_CLIENT_ID=your_client_id_here
TWITCH_CLIENT_SECRET=your_client_secret_here

# Your Twitch User ID
BROADCASTER_ID=your_twitch_user_id_here

# Webhook secret (random string)
TWITCH_WEBHOOK_SECRET=your_random_secret_string_here

# Server port
PORT=3000

# Public URL for webhooks (we'll update this in production)
WEBHOOK_URL=http://localhost:3000

# Auto-subscribe to events
AUTO_SUBSCRIBE=false
```

### 2.2 Test the Server

```bash
npm install
npm start
```

Open browser: `http://localhost:3000`

You should see the overlay. Test it:
```javascript
dev.testRace()
```

### 2.3 Test with ngrok (Simulate Production)

1. Install ngrok: https://ngrok.com/download
2. Sign up and get your authtoken
3. Run:
```bash
ngrok http 3000
```
4. Copy the HTTPS URL (e.g., `https://abc123.ngrok-free.app`)
5. Update `.env`:
```env
WEBHOOK_URL=https://abc123.ngrok-free.app
AUTO_SUBSCRIBE=true
```
6. Restart server: `npm start`
7. Test webhooks work

---

## Step 3: Choose a Hosting Service

You need a server that:
- ✅ Supports Node.js
- ✅ Has SSL (HTTPS) - **Required for Twitch webhooks**
- ✅ Allows persistent file storage
- ✅ Has a static IP or custom domain

### Recommended Options:

**Option 1: Railway (Easiest)**
- https://railway.app
- Free tier available
- Auto-deploys from GitHub
- Includes HTTPS

**Option 2: Heroku**
- https://heroku.com
- Free tier limited, but works
- Easy deployment

**Option 3: DigitalOcean**
- https://digitalocean.com
- $5/month droplet
- Full control

**Option 4: Vercel / Netlify (Frontend only)**
- Good for overlay
- But you still need backend hosting

**I'll use Railway as the example** - it's the easiest!

---

## Step 4: Deploy to Railway (Recommended)

### 4.1 Set Up Railway

1. Go to https://railway.app
2. Sign up with GitHub
3. Click **"New Project"**
4. Select **"Deploy from GitHub repo"**
5. Connect your repository
6. Select your "critter rush" repo

### 4.2 Configure Environment Variables

In Railway dashboard:
1. Go to your project
2. Click **"Variables"** tab
3. Add all your `.env` variables:
   - `TWITCH_CLIENT_ID`
   - `TWITCH_CLIENT_SECRET`
   - `BROADCASTER_ID`
   - `TWITCH_WEBHOOK_SECRET`
   - `PORT` (set to auto, Railway handles this)
   - `WEBHOOK_URL` (we'll update after deployment)
   - `AUTO_SUBSCRIBE=true`

### 4.3 Configure Build Settings

Railway should auto-detect Node.js, but verify:
1. Go to **Settings**
2. **Build Command**: `npm install` (default)
3. **Start Command**: `npm start` (default)

### 4.4 Deploy

1. Railway will auto-deploy
2. Wait for deployment to complete
3. Click on your service
4. Go to **Settings** → **Domains**
5. Generate a domain (e.g., `critter-rush-production.up.railway.app`)
6. **Copy the HTTPS URL**

### 4.5 Update Webhook URL

1. In Railway **Variables**, update:
```env
WEBHOOK_URL=https://critter-rush-production.up.railway.app
```
2. In your Twitch Application settings, update OAuth Redirect URLs:
```
https://critter-rush-production.up.railway.app
```

### 4.6 Verify Deployment

1. Visit: `https://your-railway-url.up.railway.app`
2. You should see the overlay
3. Check server logs in Railway dashboard

---

## Step 5: Configure Twitch

### 5.1 Update Twitch Application

1. Go to https://dev.twitch.tv/console/apps
2. Click your application
3. Update **OAuth Redirect URLs**: `https://your-domain.com`
4. Save

### 5.2 Subscribe to Twitch EventSub Webhooks

Your server will auto-subscribe if `AUTO_SUBSCRIBE=true`, but you can verify:

1. Check Railway logs - should see:
   ```
   Subscribed to Channel Point redemptions
   Subscribed to Bits events
   Subscribed to Subscription events
   ```

2. Or manually subscribe via Twitch API (server handles this automatically)

### 5.3 Create Channel Point Rewards

1. Go to your Twitch Creator Dashboard
2. **Creator Rewards** → **Channel Points** → **Rewards**
3. Click **"Create Custom Reward"**
4. Create these rewards:

**Reward 1: Join Race**
- **Title**: `Join Race` (must contain "join race")
- **Cost**: 100-500 points (your choice)
- **Cooldown**: Optional
- **Create**

**Reward 2-5: Bet Rewards (Optional)**
- Create rewards like "Bet on [CritterName]"
- Or use custom input reward where viewers type the name

---

## Step 6: Set Up OBS Overlay

### 6.1 Add Browser Source

1. Open OBS Studio
2. In your scene, click **"+"** → **"Browser Source"**
3. Click **"Add"**

### 6.2 Configure Browser Source

**Settings:**
- **URL**: `https://your-railway-url.up.railway.app`
- **Width**: `1920`
- **Height**: `1080`
- ✅ **Shutdown source when not visible**
- ✅ **Refresh browser when scene becomes active**
- **Custom CSS**: (optional, for styling)

### 6.3 Position Overlay

1. Right-click Browser Source → **"Transform"** → **"Fit to Screen"** (or position manually)
2. Resize and position as needed
3. Make sure it doesn't block important stream elements

---

## Step 7: Go Live and Test!

### 7.1 Start Your Stream

1. Start streaming on Twitch
2. Make sure OBS scene with overlay is active

### 7.2 Test the Integration

1. **Test Channel Points:**
   - In your channel, redeem "Join Race" reward
   - Your profile picture should appear on the overlay!

2. **Test Bits:**
   - Cheer bits in chat
   - You should appear with bits buff

3. **Test Subscription:**
   - Subscribe (or have someone subscribe)
   - Should appear with sub buff

4. **Start a Race:**
   - In browser console (F12), run:
   ```javascript
   critterRush.start(5)
   ```
   - Or use Railway's console/API endpoint

5. **Test Betting:**
   - Viewers can bet using channel points or bits with "bet [name]" message

---

## Step 8: Monitor and Troubleshoot

### 8.1 Monitor Server Logs

**Railway:**
- Go to Railway dashboard → **Deployments** → Click latest → **View Logs**

**Watch for:**
- ✅ WebSocket connections
- ✅ Twitch webhook events
- ✅ User profile picture fetches
- ❌ Any errors

### 8.2 Common Issues

**Overlay not showing:**
- Check Railway URL is correct in OBS
- Refresh Browser Source in OBS
- Check browser console (F12 in OBS preview)

**Webhooks not working:**
- Verify `WEBHOOK_URL` in Railway variables matches your domain
- Check Twitch EventSub subscription status
- Verify webhook secret matches

**Profile pictures not loading:**
- Check `TWITCH_CLIENT_ID` and `TWITCH_CLIENT_SECRET` in Railway
- Check server logs for API errors
- Verify Twitch API access

**Race not starting:**
- Check browser console for errors
- Verify critters have joined
- Check server is running

### 8.3 Useful Commands

**Check server health:**
```
https://your-domain.com/health
```

**View stats:**
```
https://your-domain.com/stats
```

**Manually start race:**
```bash
curl -X POST https://your-domain.com/trigger/start
```

**Export rankings (backup):**
```
https://your-domain.com/api/rankings/export
```

---

## Step 9: Production Tips

### 9.1 Security

- ✅ Never commit `.env` file (already in `.gitignore`)
- ✅ Don't share your Client Secret
- ✅ Use strong webhook secret
- ✅ Enable HTTPS only

### 9.2 Performance

- Railway auto-scales, but monitor usage
- Profile pictures are cached (good performance)
- Rankings sync efficiently

### 9.3 Backup

- Rankings auto-save to `data/rankings.json`
- Export regularly: `/api/rankings/export`
- Railway has automatic backups (paid tier)

### 9.4 Updates

- Push to GitHub → Railway auto-deploys
- Test on Railway preview deployments first
- Keep `.env` variables updated in Railway dashboard

---

## Step 10: Going Live Checklist

Before going live:

- [ ] Server deployed and running
- [ ] HTTPS working (Railway provides this)
- [ ] Overlay visible in OBS
- [ ] Channel Point rewards created
- [ ] Tested with actual Twitch events
- [ ] Server logs monitored
- [ ] Backup rankings export saved

**You're ready to go live! 🎉**

---

## Quick Reference

**Your URLs:**
- **Overlay**: `https://your-railway-url.up.railway.app`
- **API Base**: `https://your-railway-url.up.railway.app/api`
- **Health Check**: `https://your-railway-url.up.railway.app/health`

**Important Endpoints:**
- `GET /api/rankings` - Get all rankings
- `GET /api/rankings/export` - Backup rankings
- `POST /trigger/start` - Start race
- `POST /trigger/reset` - Reset race

**Twitch URLs:**
- Developer Console: https://dev.twitch.tv/console
- Creator Dashboard: https://dashboard.twitch.tv

---

## Need Help?

- Check server logs in Railway
- Check browser console (F12)
- Verify all environment variables are set
- Test endpoints with curl or Postman
- Review Twitch EventSub documentation

Good luck with your stream! 🎮🚀

