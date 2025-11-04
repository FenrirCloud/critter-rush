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

### 3.5. Activate Your Twitch Extension (If uploaded as Extension)

**If you uploaded this as a Twitch Extension:**

1. Go to your Twitch Creator Dashboard: https://dashboard.twitch.tv
2. Navigate to **Extensions** → **My Extensions**
3. Find your "Critter Rush" extension
4. Click **"Activate"** or **"Manage"** 
5. Choose where to display it:
   - **Panel** (right sidebar) - Recommended
   - **Overlay** (full screen overlay)
   - **Video Overlay** (transparent over video)
6. Click **"Activate on Channel"**
7. The extension should now be live on your channel!

**Note:** If you're using it as a web overlay (OBS Browser Source), skip this step and go to Step 4.

### 4. OBS Setup (5 min)

1. OBS → Add Browser Source
2. URL: Your Railway URL
3. Width: 1920, Height: 1080
4. ✅ Refresh browser when scene becomes active

### 5. Start Your Stream (5 min)

1. **Start streaming** on Twitch
2. **If using Twitch Extension:**
   - Extension should automatically appear based on your activation settings
   - Viewers can see it in the extension panel/overlay
3. **If using OBS Browser Source:**
   - Make sure your scene with the Browser Source is active
   - The overlay should be visible on your stream

### 6. Test and Start Your First Race (5 min)

1. Redeem **"Join Race"** channel point reward
2. You should appear on the overlay!
3. **Start a race:**
   - **Option A:** Open browser console (F12) on your overlay page → type: `critterRush.start(5)`
   - **Option B:** Use the API: Send POST request to `https://your-railway-url/trigger/start`
   - **Option C:** Click the **"Start Race"** button in the control panel
4. Watch the critters race! 🏁

### 7. Set Up Chat Commands (Optional)

Add `!addracer "name"` command for streamer/mods to manually add racers:

1. See **[CHAT_COMMANDS.md](./CHAT_COMMANDS.md)** for complete setup instructions
2. Quick setup with Nightbot:
   - Go to https://nightbot.tv/ → Commands → Add Custom Command
   - Command: `!addracer`
   - Message: `$(urlfetch json https://YOUR-SERVER-URL/api/chat-command?command=addracer&racerName=$(querystring)&username=$(user)&isMod=$(mod)&isBroadcaster=$(broadcaster))`
   - Set User Level to **Moderator**

**Done! You're live! 🎉**

---

## Important Notes

### Server Must Stay Running

⚠️ **Yes, you need to keep the server running!** The extension requires the server to:
- Handle WebSocket connections
- Process Twitch webhooks (channel points, bits, subscriptions)
- Execute chat commands
- Fetch user profile pictures

If the server goes down, the extension will stop working. Keep it running 24/7 using:
- Railway (auto-deploys, runs continuously)
- Heroku (runs until dyno sleeps on free tier)
- A VPS/dedicated server
- Any other hosting service that keeps processes running

---

## Full Details

See `DEPLOYMENT_GUIDE.md` for complete instructions.

