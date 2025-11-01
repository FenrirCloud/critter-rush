# Quick Start - Get Live in 30 Minutes

## Fast Track Setup

### 1. Get Twitch Credentials (5 min)

1. https://dev.twitch.tv/console → Create Application
2. Save Client ID and Client Secret
3. Get User ID: https://www.streamweasels.com/support/convert-twitch-username-to-user-id/
4. Generate webhook secret (any random 32-char string)

### 2. Deploy to Railway (10 min)

1. Push code to GitHub
2. https://railway.app → New Project → Deploy from GitHub
3. Add environment variables:
   ```
   TWITCH_CLIENT_ID=xxx
   TWITCH_CLIENT_SECRET=xxx
   BROADCASTER_ID=xxx
   TWITCH_WEBHOOK_SECRET=xxx
   WEBHOOK_URL=https://your-app.up.railway.app
   AUTO_SUBSCRIBE=true
   ```
4. Copy your Railway URL

### 3. Set Up Twitch (5 min)

1. Creator Dashboard → Channel Points → Create Reward: "Join Race"
2. Update Twitch App OAuth URL to your Railway URL

### 4. OBS Setup (5 min)

1. OBS → Add Browser Source
2. URL: Your Railway URL
3. Width: 1920, Height: 1080
4. ✅ Refresh browser when scene becomes active

### 5. Test (5 min)

1. Start stream
2. Redeem "Join Race" channel point
3. You should appear on overlay!
4. Start race: Open browser console → `critterRush.start(5)`

**Done! You're live! 🎉**

---

## Full Details

See `DEPLOYMENT_GUIDE.md` for complete instructions.

