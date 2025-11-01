# Critter Rush - Twitch Mini Game 🎮

A fun sprite race mini game for Twitch streams where viewers can join the race and bet using Channel Points, Bits, or Subscriptions. Features a ranking system, beautiful UI, and real-time betting.

## Features

- **Sprite Race Game**: Watch critters race to the finish line
- **Betting System**: Viewers can bet using Channel Points, Bits, or Subscriptions
- **Buff System**: Different buffs based on contribution type:
- **Subscriptions**: 50% speed boost (best buff)
- **Bits**: 25% speed boost
- **Channel Points**: 10% speed boost
- **Ranking System**: Tracks wins, races, and betting performance
- **Modern UI**: Beautiful, animated interface with live betting display
- **Leaderboard**: Shows top 10 players with stats

## 🚀 Quick Start (30 Minutes)

Want to get live fast? See **[QUICK_START.md](./QUICK_START.md)**

## 📚 Complete Deployment Guide

Ready to deploy to Twitch? See **[DEPLOYMENT_GUIDE.md](./DEPLOYMENT_GUIDE.md)** for step-by-step instructions.

## Setup Instructions

### 1. Prerequisites

- Node.js (v14 or higher)
- Twitch Developer Account
- OBS Studio or similar streaming software

### 2. Install Dependencies

```bash
npm install
```

### 3. Environment Variables

Create a `.env` file in the root directory:

```env
# Twitch API Credentials (get from https://dev.twitch.tv/console)
TWITCH_CLIENT_ID=your_client_id
TWITCH_CLIENT_SECRET=your_client_secret

# Your Twitch User ID (get from https://www.streamweasels.com/support/convert-twitch-username-to-user-id/)
BROADCASTER_ID=your_twitch_user_id

# Webhook secret (generate a random string)
TWITCH_WEBHOOK_SECRET=your_random_secret_string

# Server port (default: 3000)
PORT=3000

# Public URL for webhooks (use ngrok for local development)
WEBHOOK_URL=https://your-domain.com

# Auto-subscribe to events on startup (optional)
AUTO_SUBSCRIBE=true
```

### 4. Configure Twitch Channel Points Rewards

In your Twitch Creator Dashboard, create these Channel Point Rewards:

1. **"Join Race"** - Cost: 100-500 points
   - This allows viewers to join the race

2. **"Bet on [CritterName]"** - Cost: 50-1000 points
   - Create multiple rewards, one for each critter name (or use custom input)
   - Examples: "Bet on Alice", "Bet on Bob"

### 5. Start the Server

```bash
npm start
```

Or for development with auto-reload:

```bash
npm run dev
```

### 6. Local Development Setup (using ngrok)

For local testing, use ngrok to expose your server:

```bash
ngrok http 3000
```

Update your `.env` file with the ngrok URL:
```env
WEBHOOK_URL=https://your-ngrok-url.ngrok.io
```

### 7. Add Overlay to OBS

1. In OBS Studio, add a **Browser Source**
2. URL: `file:///path/to/frontend/overlay.html` (local file) or host it online
3. Width: 1920px
4. Height: 1080px
5. Check "Shutdown source when not visible" and "Refresh browser when scene becomes active"

### 8. Connect Overlay to Server

The overlay connects to the server via WebSocket automatically when opened. Make sure:
- The server is running
- The overlay HTML file has the correct WebSocket connection (update if needed)

## Usage

### For Streamers

**Start a Race:**
- Viewers join by redeeming channel points, cheering bits, or subscribing
- Use the browser console: `critterRush.start(5)` (5 second countdown)
- Or use the API: `POST http://localhost:3000/trigger/start`

**Reset Race:**
- Browser console: `critterRush.reset()`
- Or API: `POST http://localhost:3000/trigger/reset`

### For Viewers

**Join the Race:**
- Redeem "Join Race" channel point reward
- Cheer bits in chat (automatically joins with bits buff)
- Subscribe to channel (automatically joins with sub buff)

**Place a Bet:**
- Redeem "Bet on [Name]" channel point reward
- Cheer bits with message like "bet Alice" or "bet Bob"

### Developer Functions

Open browser console and use:

```javascript
// Add a test critter
critterRush.join('PlayerName', 'sub'); // or 'bits', 'points', or null

// Place a bet
critterRush.bet('ViewerName', 'PlayerName', 100, 'points');

// Start race with countdown
critterRush.start(5);

// Reset race
critterRush.reset();

// Quick test
dev.testRace(); // Adds 4 test critters and starts race
```

## Game Mechanics

### Buff System

- **Subscriptions**: 1.5x speed multiplier (fastest)
- **Bits**: 1.25x speed multiplier
- **Channel Points**: 1.1x speed multiplier
- **No buff**: Base speed with randomness

### Betting Payouts

Winners receive:
- **Sub bets**: 2.5x return
- **Bits bets**: 2.0x return
- **Points bets**: 1.5x return

### Ranking System

Rankings are based on:
- Number of wins
- Net winnings (total winnings - total spent)
- Stored in browser localStorage

## API Endpoints

### Server Endpoints

- `GET /health` - Health check
- `GET /stats` - Server statistics
- `POST /trigger/start` - Manually start race
- `POST /trigger/reset` - Manually reset race
- `POST /webhook/channel-points` - Twitch webhook for channel points
- `POST /webhook/bits` - Twitch webhook for bits
- `POST /webhook/subscription` - Twitch webhook for subscriptions

### WebSocket Messages (Server → Overlay)

```json
{
  "type": "channel-points-join",
  "username": "ViewerName",
  "amount": 100,
  "buffType": "points"
}

{
  "type": "bits-bet",
  "username": "ViewerName",
  "critterName": "Alice",
  "amount": 100,
  "betType": "bits"
}
```

## Customization

### Adjust Buff Multipliers

Edit `frontend/js/overlay.js`:

```javascript
const BUFF_MULTIPLIERS = {
    sub: 1.5,      // Change these values
    bits: 1.25,
    points: 1.1
};
```

### Adjust Payout Multipliers

Edit `frontend/js/overlay.js`:

```javascript
const PAYOUT_MULTIPLIERS = {
    sub: 2.5,      // Change these values
    bits: 2.0,
    points: 1.5
};
```

### Change Colors/Styling

Edit `frontend/css/overlay.css` to customize the appearance.

## Testing with Real Twitch Environment

To test with actual Twitch events (channel points, bits, subscriptions), see **[TESTING_TWITCH.md](./TESTING_TWITCH.md)** for a complete guide.

Quick start:
1. Install ngrok: `ngrok http 3000`
2. Update `.env` with your ngrok URL: `WEBHOOK_URL=https://your-ngrok-url.ngrok-free.app`
3. Set up Twitch credentials in `.env`
4. Create "Join Race" channel point reward on Twitch
5. Start server: `npm start`
6. Redeem the reward and watch your profile picture appear!

You can also run the test script:
```bash
# Windows PowerShell
.\test-twitch.ps1
```

## Troubleshooting

**Overlay not connecting to server:**
- Check server is running
- Verify WebSocket connection in browser console
- Check firewall/port settings

**Twitch events not working:**
- Verify webhook URL is publicly accessible
- Check Twitch EventSub subscription status
- Verify webhook secret matches in both Twitch and server

**Race not starting:**
- Check browser console for errors
- Verify critters have joined
- Try manual start: `critterRush.start()`

## License

MIT

## Contributing

Feel free to submit issues and enhancement requests!

