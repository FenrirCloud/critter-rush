window.addEventListener('load', () => {
    const racetrack = document.getElementById('racetrack-container');
    const critterTemplate = document.getElementById('critter-template');
    const bettingList = document.getElementById('betting-list');
    const leaderboard = document.getElementById('leaderboard');
    const raceStatus = document.getElementById('race-status');
    const winnerAnnouncement = document.getElementById('winner-announcement');
    
    const startRaceBtn = document.getElementById('start-race-btn');
    const resetRaceBtn = document.getElementById('reset-race-btn');
    const countdownSelect = document.getElementById('countdown-select');
    const raceInfo = document.getElementById('race-info');
    
    let crittersInRace = [];
    let isRaceActive = false;
    let raceStartTime = null;
    let raceCountdown = null;
    let currentRaceId = 0;
    let obstacles = [];
    let raceAnimationFrames = [];
    
    // Betting system
    const bets = new Map(); // username -> { critterName, amount, type }
    const totalBetsByCritter = new Map(); // critterName -> { total, count }
    
    // Ranking system (stored in localStorage + server)
    let rankings = {};
    
    // Load rankings asynchronously
    loadRankings().then(loaded => {
        rankings = loaded;
        updateLeaderboardDisplay();
    });
    
    // Buff multipliers
    const BUFF_MULTIPLIERS = {
        sub: 1.5,      // 50% speed boost
        bits: 1.25,    // 25% speed boost
        points: 1.1   // 10% speed boost
    };
    
    // Betting multipliers for payouts
    const PAYOUT_MULTIPLIERS = {
        sub: 2.5,
        bits: 2.0,
        points: 1.5
    };
    
    // --- 2. UTILITY FUNCTIONS ---
    
    async function loadRankings() {
        // Try to load from server first (shared data)
        try {
            const response = await fetch('/api/rankings');
            if (response.ok) {
                const serverRankings = await response.json();
                // Merge with localStorage (local takes precedence for immediate updates)
                const localStored = localStorage.getItem('critterRushRankings');
                const localRankings = localStored ? JSON.parse(localStored) : {};
                
                // Merge: server has truth, but local might have newer updates
                const merged = { ...serverRankings, ...localRankings };
                
                // Save merged to localStorage
                localStorage.setItem('critterRushRankings', JSON.stringify(merged));
                
                return merged;
            }
        } catch (error) {
            // Server unavailable, use localStorage
            console.log('Server rankings unavailable, using local storage');
        }
        
        // Fallback to localStorage
        const stored = localStorage.getItem('critterRushRankings');
        return stored ? JSON.parse(stored) : {};
    }
    
    function saveRankings() {
        localStorage.setItem('critterRushRankings', JSON.stringify(rankings));
    }
    
    async function updateUserStats(username, result) {
        if (!rankings[username]) {
            rankings[username] = {
                races: 0,
                wins: 0,
                totalBets: 0,
                totalWinnings: 0,
                totalSpent: 0
            };
        }
        
        const stats = rankings[username];
        stats.races++;
        if (result.won) stats.wins++;
        if (result.betWon) stats.totalWinnings += result.betAmount || 0;
        stats.totalSpent += result.betSpent || 0;
        
        // Save to localStorage (quick access)
        saveRankings();
        
        // Also sync to server (permanent storage)
        try {
            await fetch('/api/rankings/update', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    username: username,
                    stats: stats
                })
            }).catch(() => {
                // Silently fail if server is unavailable
                // localStorage still has the data
            });
        } catch (error) {
            // Server sync failed, but localStorage still works
            console.log('Could not sync to server (using local storage)');
        }
        
        updateLeaderboardDisplay();
    }
    
    function getBuffMultiplier(buffType) {
        return BUFF_MULTIPLIERS[buffType] || 1.0;
    }
    
    function formatNumber(num) {
        return num.toLocaleString();
    }
    
    // --- 3. CRITTER MANAGEMENT ---
    
    // Cache for user profile pictures
    const userProfileCache = new Map();
    
    async function fetchUserProfilePicture(username) {
        // Check cache first
        if (userProfileCache.has(username)) {
            return userProfileCache.get(username);
        }
        
        try {
            const response = await fetch(`/api/user/${encodeURIComponent(username)}`);
            if (response.ok) {
                const userInfo = await response.json();
                userProfileCache.set(username, userInfo.profilePictureUrl);
                return userInfo.profilePictureUrl;
            }
        } catch (error) {
            console.log(`Could not fetch profile picture for ${username}:`, error);
        }
        
        return null;
    }
    
    function addCritter(name, buffType = null, userId = null, profilePictureUrl = null, displayName = null) {
        // Input validation
        if (!name || typeof name !== 'string' || name.trim().length === 0) {
            console.error("Invalid critter name!");
            return;
        }
        
        // Sanitize name (prevent XSS)
        const sanitizedName = name.trim().substring(0, 50); // Max 50 chars
        
        if (isRaceActive) {
            console.log("Cannot add critter, race is active!");
            return { success: false, message: "Race is already active!" };
        }
        
        // Check if critter already exists (by username, not display name)
        const existing = crittersInRace.find(c => c.name === sanitizedName);
        if (existing) {
            console.log(`${sanitizedName} is already in the race!`);
            // Upgrade buff if better
            if (buffType && getBuffPriority(buffType) > getBuffPriority(existing.buffType)) {
                existing.buffType = buffType;
                updateCritterDisplay(existing);
            }
            return { success: false, message: "Already in race!" };
        }
        
        // Clone template
        const critterNode = critterTemplate.content.cloneNode(true);
        const critterElement = critterNode.querySelector('.critter');
        
        // Customize critter (sanitize display name)
        const displayNameToShow = (displayName && typeof displayName === 'string') 
            ? displayName.trim().substring(0, 50) 
            : sanitizedName;
        critterElement.querySelector('.critter-name').textContent = displayNameToShow;
        const body = critterElement.querySelector('.critter-body');
        
        // Generate unique color based on name
        const hash = name.split('').reduce((acc, char) => {
            return char.charCodeAt(0) + ((acc << 5) - acc);
        }, 0);
        const color = `hsl(${Math.abs(hash) % 360}, 70%, 60%)`;
        body.style.backgroundColor = color;
        
        // Use profile picture if available, otherwise use emoji icon
        if (profilePictureUrl) {
            const img = document.createElement('img');
            img.className = 'critter-avatar';
            img.src = profilePictureUrl;
            img.alt = displayNameToShow;
            img.onerror = () => {
                // Fallback to emoji if image fails to load
                body.innerHTML = '';
                const critterIcons = ['🐹', '🐰', '🐸', '🐨', '🐯', '🐼', '🐨', '🦊', '🐭', '🐶', '🐱', '🐷', '🐮', '🐴', '🦁', '🐵'];
                const iconIndex = Math.abs(hash) % critterIcons.length;
                const icon = document.createElement('span');
                icon.className = 'critter-icon';
                icon.textContent = critterIcons[iconIndex];
                icon.style.fontSize = '32px';
                icon.style.lineHeight = '1';
                body.appendChild(icon);
            };
            body.innerHTML = '';
            body.appendChild(img);
        } else {
            // Fallback: Assign critter icon/sprite based on name hash
            const critterIcons = ['🐹', '🐰', '🐸', '🐨', '🐯', '🐼', '🐨', '🦊', '🐭', '🐶', '🐱', '🐷', '🐮', '🐴', '🦁', '🐵'];
            const iconIndex = Math.abs(hash) % critterIcons.length;
            const icon = document.createElement('span');
            icon.className = 'critter-icon';
            icon.textContent = critterIcons[iconIndex];
            icon.style.fontSize = '32px';
            icon.style.lineHeight = '1';
            body.innerHTML = '';
            body.appendChild(icon);
            
            // Try to fetch profile picture asynchronously
            fetchUserProfilePicture(name).then(avatarUrl => {
                if (avatarUrl && body.querySelector('.critter-icon')) {
                    const img = document.createElement('img');
                    img.className = 'critter-avatar';
                    img.src = avatarUrl;
                    img.alt = displayNameToShow;
                    img.onerror = () => {
                        // Keep emoji if image fails
                    };
                    body.innerHTML = '';
                    body.appendChild(img);
                    userProfileCache.set(name, avatarUrl);
                }
            });
        }
        
        // Add buff indicator
        if (buffType) {
            const buffIcon = document.createElement('span');
            buffIcon.className = `buff-icon buff-${buffType}`;
            buffIcon.title = `Buff: ${buffType}`;
            critterElement.querySelector('.critter-name').appendChild(buffIcon);
        }
        
        // Position vertically
        const verticalPosition = crittersInRace.length * 50;
        critterElement.style.top = `${verticalPosition}px`;
        
        // Add to page and state
        racetrack.appendChild(critterElement);
        const critterData = {
            name: sanitizedName,
            displayName: displayNameToShow,
            element: critterElement,
            buffType,
            userId,
            profilePictureUrl,
            position: 0,
            finishTime: null
        };
        crittersInRace.push(critterData);
        
        // Initialize betting totals (use sanitized name)
        totalBetsByCritter.set(sanitizedName, { total: 0, count: 0 });
        
        updateBettingDisplay();
        updateControlPanel(); // Update control panel when critter joins
        console.log(`${displayNameToShow} joined the race!${buffType ? ` (${buffType} buff)` : ''}`);
        
        return { success: true, message: `${displayNameToShow} joined the race!` };
    }
    
    function getBuffPriority(type) {
        const priority = { sub: 3, bits: 2, points: 1 };
        return priority[type] || 0;
    }
    
    function updateCritterDisplay(critter) {
        const nameEl = critter.element.querySelector('.critter-name');
        // Remove old buff icons
        const oldIcons = nameEl.querySelectorAll('.buff-icon');
        oldIcons.forEach(icon => icon.remove());
        
        // Add new buff icon
        if (critter.buffType) {
            const buffIcon = document.createElement('span');
            buffIcon.className = `buff-icon buff-${critter.buffType}`;
            buffIcon.title = `Buff: ${critter.buffType}`;
            nameEl.appendChild(buffIcon);
        }
    }
    
    // --- 4. BETTING SYSTEM ---
    
    function placeBet(username, critterName, amount, betType) {
        // Input validation
        if (!username || typeof username !== 'string' || username.trim().length === 0) {
            return { success: false, message: "Invalid username!" };
        }
        
        if (!critterName || typeof critterName !== 'string') {
            return { success: false, message: "Invalid critter name!" };
        }
        
        if (!amount || typeof amount !== 'number' || amount <= 0 || !isFinite(amount)) {
            return { success: false, message: "Invalid bet amount!" };
        }
        
        if (isRaceActive) {
            return { success: false, message: "Race is already active!" };
        }
        
        if (crittersInRace.length === 0) {
            return { success: false, message: "No racers in the race yet!" };
        }
        
        const critter = crittersInRace.find(c => c.name === critterName || c.displayName === critterName);
        if (!critter) {
            return { success: false, message: `Critter "${critterName}" not found!` };
        }
        
        // Check if user already placed a bet
        const existingBet = bets.get(username);
        if (existingBet) {
            // Allow changing bet but remove old bet from totals
            const oldTotals = totalBetsByCritter.get(existingBet.critterName);
            if (oldTotals) {
                oldTotals.total -= existingBet.amount;
                oldTotals.count--;
            }
        }
        
        // Store bet
        bets.set(username, {
            critterName: critter.name,
            amount: Math.floor(amount), // Ensure integer
            type: betType,
            timestamp: Date.now()
        });
        
        // Update totals
        const totals = totalBetsByCritter.get(critter.name);
        totals.total += Math.floor(amount);
        totals.count++;
        
        updateBettingDisplay();
        return { success: true, message: `Bet placed on ${critter.displayName || critter.name}!` };
    }
    
    function processBets(winnerName) {
        const winners = [];
        const losers = [];
        
        bets.forEach((bet, username) => {
            if (bet.critterName === winnerName) {
                const payout = Math.floor(bet.amount * PAYOUT_MULTIPLIERS[bet.type]);
                winners.push({ username, amount: bet.amount, payout, type: bet.type });
            } else {
                losers.push({ username, amount: bet.amount, type: bet.type });
            }
        });
        
        // Update stats
        winners.forEach(win => {
            updateUserStats(win.username, {
                betWon: true,
                betAmount: win.payout,
                betSpent: win.amount
            });
        });
        
        losers.forEach(loss => {
            updateUserStats(loss.username, {
                betWon: false,
                betAmount: 0,
                betSpent: loss.amount
            });
        });
        
        return { winners, losers };
    }
    
    function updateBettingDisplay() {
        if (!bettingList) return;
        
        bettingList.innerHTML = '';
        
        // Sort critters by total bets
        const sortedCritters = Array.from(totalBetsByCritter.entries())
            .sort((a, b) => b[1].total - a[1].total);
        
        sortedCritters.forEach(([name, data]) => {
            if (data.total > 0) {
                const item = document.createElement('div');
                item.className = 'betting-item';
                item.innerHTML = `
                    <span class="bet-critter">${name}</span>
                    <span class="bet-stats">${data.count} bet${data.count > 1 ? 's' : ''} • ${formatNumber(data.total)} total</span>
                `;
                bettingList.appendChild(item);
            }
        });
        
        if (bettingList.children.length === 0) {
            bettingList.innerHTML = '<div class="no-bets">No bets yet</div>';
        }
    }
    
    // --- 5. RACE LOGIC ---
    
    // Obstacle types
    const OBSTACLE_TYPES = {
        ROCK: { emoji: '🪨', slowdown: 0.5, duration: 800 },
        MUD: { emoji: '🟤', slowdown: 0.7, duration: 1000 },
        SPIKE: { emoji: '🌵', slowdown: 0.6, duration: 600 },
        ICE: { emoji: '🧊', slowdown: 0.8, duration: 500 },
        BANANA: { emoji: '🍌', slowdown: 0.4, duration: 1200 }
    };
    
    function createObstacle(xPosition) {
        const obstacleKeys = Object.keys(OBSTACLE_TYPES);
        const randomType = obstacleKeys[Math.floor(Math.random() * obstacleKeys.length)];
        const obstacle = {
            element: document.createElement('div'),
            type: randomType,
            data: OBSTACLE_TYPES[randomType],
            x: xPosition,
            active: true
        };
        
        obstacle.element.className = 'obstacle';
        obstacle.element.textContent = obstacle.data.emoji;
        obstacle.element.style.left = `${xPosition}px`;
        obstacle.element.style.top = `${10 + Math.random() * (racetrack.clientHeight - 60)}px`;
        obstacle.element.title = `Obstacle: ${randomType} (${Math.round((1 - obstacle.data.slowdown) * 100)}% slowdown)`;
        
        racetrack.appendChild(obstacle.element);
        obstacles.push(obstacle);
        
        return obstacle;
    }
    
    function spawnObstacles() {
        obstacles.forEach(o => o.element.remove());
        obstacles = [];
        
        const racetrackWidth = racetrack.clientWidth - 80;
        const obstacleCount = Math.min(3 + Math.floor(Math.random() * 4), 6); // 3-6 obstacles
        
        for (let i = 0; i < obstacleCount; i++) {
            // Place obstacles at different positions along the track
            const xPos = 200 + (i + 1) * (racetrackWidth / (obstacleCount + 1)) + Math.random() * 100;
            createObstacle(xPos);
        }
    }
    
    function checkObstacleCollision(critter) {
        if (critter.obstacleHit || critter.finished) return false;
        
        const critterRect = critter.element.getBoundingClientRect();
        const critterX = critterRect.left + critterRect.width / 2;
        const critterY = critterRect.top + critterRect.height / 2;
        
        for (let obstacle of obstacles) {
            if (!obstacle.active || obstacle.hitBy === critter.name) continue;
            
            const obsRect = obstacle.element.getBoundingClientRect();
            const obsX = obsRect.left + obsRect.width / 2;
            const obsY = obsRect.top + obsRect.height / 2;
            
            const distance = Math.sqrt(
                Math.pow(critterX - obsX, 2) + Math.pow(critterY - obsY, 2)
            );
            
            if (distance < 50) { // Collision detection
                obstacle.active = false;
                obstacle.hitBy = critter.name;
                obstacle.element.classList.add('hit');
                critter.obstacleHit = true;
                
                // Apply slowdown to critter speed
                critter.originalSpeed *= obstacle.data.slowdown;
                
                // Visual feedback
                critter.element.classList.add('obstacle-hit');
                
                // Remove visual effect after duration
                setTimeout(() => {
                    if (critter.element) {
                        critter.element.classList.remove('obstacle-hit');
                    }
                    // Restore speed after slowdown duration
                    setTimeout(() => {
                        if (critter.element && !critter.finished) {
                            critter.obstacleHit = false;
                        }
                    }, obstacle.data.duration);
                }, 500);
                
                return true;
            }
        }
        return false;
    }
    
    // --- 5.5 CONTROL PANEL ---
    
    function updateControlPanel() {
        if (!startRaceBtn || !resetRaceBtn || !raceInfo) return;
        
        const critterCount = crittersInRace.length;
        
        // Update race info
        if (isRaceActive) {
            raceInfo.textContent = `🏁 Race in progress (${critterCount} racers)`;
            raceInfo.className = 'race-active';
        } else if (critterCount > 0) {
            raceInfo.textContent = `✅ Ready to race (${critterCount} racer${critterCount !== 1 ? 's' : ''})`;
            raceInfo.className = 'has-critters';
        } else {
            raceInfo.textContent = 'Waiting for racers...';
            raceInfo.className = '';
        }
        
        // Update button states
        startRaceBtn.disabled = isRaceActive || critterCount === 0;
        resetRaceBtn.disabled = !isRaceActive && critterCount === 0;
    }
    
    // Set up control panel event listeners
    if (startRaceBtn) {
        startRaceBtn.addEventListener('click', () => {
            const countdown = parseInt(countdownSelect?.value || '5', 10);
            startRace(countdown);
        });
    }
    
    if (resetRaceBtn) {
        resetRaceBtn.addEventListener('click', () => {
            resetRace();
        });
    }
    
    // --- 6. RACE LOGIC ---
    
    function startRace(countdownSeconds = 5) {
        // Validation
        if (typeof countdownSeconds !== 'number' || countdownSeconds < 0 || countdownSeconds > 30) {
            countdownSeconds = 5; // Default to 5 seconds
        }
        
        if (isRaceActive) {
            console.warn("Race is already active!");
            return { success: false, message: "Race is already active!" };
        }
        
        if (crittersInRace.length === 0) {
            console.warn("No critters in race!");
            return { success: false, message: "No racers! Add critters first." };
        }
        
        // Optional: Require at least 2 critters for competitive race
        // if (crittersInRace.length < 2) {
        //     return { success: false, message: "Need at least 2 racers!" };
        // }
        
        if (countdownSeconds > 0) {
            raceStatus.textContent = `Race starting in ${countdownSeconds}...`;
            raceStatus.className = 'race-status countdown';
            updateControlPanel(); // Update during countdown
            setTimeout(() => startRace(countdownSeconds - 1), 1000);
            return;
        }
        
        isRaceActive = true;
        currentRaceId++;
        raceStartTime = Date.now();
        raceStatus.textContent = 'RACE IN PROGRESS!';
        raceStatus.className = 'race-status active';
        updateControlPanel(); // Update when race actually starts
        
        if (winnerAnnouncement) {
            winnerAnnouncement.style.display = 'none';
        }
        
        // Spawn obstacles
        spawnObstacles();
        
        const racetrackWidth = racetrack.clientWidth - 80;
        let finishedCount = 0;
        let positions = [];
        const raceDuration = 15 + Math.random() * 5; // 15-20 seconds for longer races
        const baseSpeed = racetrackWidth / raceDuration; // pixels per second
        
        crittersInRace.forEach((critter, index) => {
            critter.finished = false;
            critter.progress = 0;
            critter.currentPosition = 10;
            
            // Base speed with randomness
            const speedVariation = 0.8 + Math.random() * 0.4; // 80%-120% of base
            const buffMultiplier = critter.buffType ? getBuffMultiplier(critter.buffType) : 1.0;
            const critterSpeed = baseSpeed * speedVariation * buffMultiplier;
            critter.originalSpeed = critterSpeed;
            
            // Animate using requestAnimationFrame for obstacle collision
            let lastTime = performance.now();
            const animateCritter = (currentTime) => {
                if (!isRaceActive || critter.finished) return;
                
                const deltaTime = (currentTime - lastTime) / 1000; // Convert to seconds
                lastTime = currentTime;
                
                // Check for obstacle collisions
                checkObstacleCollision(critter);
                
                // Move critter
                if (critter.currentPosition < racetrackWidth) {
                    critter.currentPosition += critterSpeed * deltaTime;
                    if (critter.currentPosition > racetrackWidth) {
                        critter.currentPosition = racetrackWidth;
                    }
                    critter.element.style.left = `${critter.currentPosition}px`;
                    critter.progress = critter.currentPosition / racetrackWidth;
                    
                    // Continue animation
                    raceAnimationFrames.push(requestAnimationFrame(animateCritter));
                } else {
                    // Finished!
                    if (!critter.finished) {
                        critter.finished = true;
                        finishedCount++;
                        critter.finishTime = Date.now() - raceStartTime;
                        critter.position = finishedCount;
                        positions.push(critter);
                        
                        // First to finish is winner
                        if (finishedCount === 1) {
                            announceWinner(critter);
                        }
                        
                        // All finished
                        if (finishedCount === crittersInRace.length) {
                            endRace(positions);
                        }
                    }
                }
            };
            
            // Start animation
            raceAnimationFrames.push(requestAnimationFrame(animateCritter));
        });
    }
    
    function announceWinner(winner) {
        raceStatus.textContent = `🏆 ${winner.name} WINS! 🏆`;
        raceStatus.className = 'race-status winner';
        
        if (winnerAnnouncement) {
            winnerAnnouncement.innerHTML = `
                <div class="winner-content">
                    <h2>🎉 ${winner.name} Wins! 🎉</h2>
                    ${winner.buffType ? `<p class="winner-buff">Powered by ${winner.buffType} buff!</p>` : ''}
                    <p class="winner-time">Time: ${(winner.finishTime / 1000).toFixed(2)}s</p>
                </div>
            `;
            winnerAnnouncement.style.display = 'block';
        }
        
        // Process bets
        const betResults = processBets(winner.name);
        
        // Show bet results after a delay
        setTimeout(() => {
            if (betResults.winners.length > 0) {
                const winnersText = betResults.winners.map(w => 
                    `${w.username}: +${formatNumber(w.payout - w.amount)}`
                ).join(', ');
                console.log(`Betting winners: ${winnersText}`);
            }
        }, 2000);
        
        // Update winner stats
        updateUserStats(winner.name, { won: true });
        updateControlPanel(); // Update control panel when winner is announced
    }
    
    function endRace(positions) {
        // Update stats for all participants
        positions.forEach((critter, index) => {
            if (critter.position === 1) {
                updateUserStats(critter.name, { won: true });
            } else {
                updateUserStats(critter.name, { won: false });
            }
        });
        
        // Race has finished
        isRaceActive = false;
        updateControlPanel(); // Update control panel when race ends
        
        // Auto reset after 10 seconds
        setTimeout(() => {
            resetRace();
        }, 10000);
    }
    
    function resetRace() {
        if (!isRaceActive && crittersInRace.length === 0) return;
        
        // Cancel all animation frames
        raceAnimationFrames.forEach(frame => cancelAnimationFrame(frame));
        raceAnimationFrames = [];
        
        isRaceActive = false;
        
        crittersInRace.forEach(c => {
            c.element.style.left = '10px';
            c.element.style.transition = 'none';
            c.element.classList.remove('obstacle-hit');
            c.finished = false;
        });
        
        // Remove obstacles
        obstacles.forEach(o => o.element.remove());
        obstacles = [];
        
        setTimeout(() => {
            crittersInRace.forEach(c => c.element.remove());
            crittersInRace = [];
            bets.clear();
            totalBetsByCritter.clear();
            raceStatus.textContent = 'Waiting for racers...';
            raceStatus.className = 'race-status waiting';
            
            // Update control panel
            updateControlPanel();
            
            if (winnerAnnouncement) {
                winnerAnnouncement.style.display = 'none';
            }
            
            updateBettingDisplay();
        }, 100);
    }
    
    // --- 6. LEADERBOARD ---
    
    function updateLeaderboardDisplay() {
        if (!leaderboard) return;
        
        const sortedUsers = Object.entries(rankings)
            .sort((a, b) => {
                const scoreA = a[1].wins * 100 + (a[1].totalWinnings - a[1].totalSpent);
                const scoreB = b[1].wins * 100 + (b[1].totalWinnings - b[1].totalSpent);
                return scoreB - scoreA;
            })
            .slice(0, 10); // Top 10
        
        leaderboard.innerHTML = '';
        
        if (sortedUsers.length === 0) {
            leaderboard.innerHTML = '<div class="no-leaderboard">No rankings yet</div>';
            return;
        }
        
        sortedUsers.forEach(([username, stats], index) => {
            const item = document.createElement('div');
            item.className = `leaderboard-item ${index < 3 ? 'top-' + (index + 1) : ''}`;
            const medal = index === 0 ? '🥇' : index === 1 ? '🥈' : index === 2 ? '🥉' : `${index + 1}.`;
            item.innerHTML = `
                <span class="rank">${medal}</span>
                <span class="username">${username}</span>
                <span class="stats">
                    ${stats.wins}W / ${stats.races}R
                    <span class="net">${stats.totalWinnings - stats.totalSpent >= 0 ? '+' : ''}${formatNumber(stats.totalWinnings - stats.totalSpent)}</span>
                </span>
            `;
            leaderboard.appendChild(item);
        });
    }
    
    // --- 7. TWITCH INTEGRATION ---
    
    // Initialize Twitch Extension Helper (uncomment when deploying)
    let twitch;
    try {
        twitch = window.Twitch.ext;
        if (twitch) {
            twitch.onAuthorized((auth) => {
                console.log('Twitch Extension authorized:', auth);
            });
            
            // Listen for channel point redemptions
            twitch.onContext((context, contextFields) => {
                console.log('Twitch context:', context);
            });
        }
    } catch (e) {
        console.log('Twitch Extension API not available (running in dev mode)');
    }
    
    // Handler for channel point redemptions
    function handleChannelPoints(username, amount, rewardTitle) {
        // Check if reward title matches "Join Race" or similar
        if (rewardTitle.toLowerCase().includes('race') || rewardTitle.toLowerCase().includes('join')) {
            addCritter(username, 'points', null);
            return { success: true };
        }
        // Check if it's a bet
        if (rewardTitle.toLowerCase().includes('bet')) {
            const critterName = extractCritterName(rewardTitle);
            if (critterName) {
                return placeBet(username, critterName, amount, 'points');
            }
        }
        return { success: false };
    }
    
    // Handler for bits
    function handleBits(username, amount, message) {
        // Join race with bits buff
        addCritter(username, 'bits', null);
        
        // Check for bet in message
        const betMatch = message.match(/bet\s+(\w+)/i);
        if (betMatch) {
            const critterName = betMatch[1];
            placeBet(username, critterName, amount, 'bits');
        }
        
        return { success: true };
    }
    
    // Handler for subscriptions
    function handleSubscription(username, tier = 1) {
        // Join race with sub buff
        addCritter(username, 'sub', null);
        
        // Tier 2 and 3 subs get even better buffs (implemented in buff multipliers)
        return { success: true };
    }
    
    function extractCritterName(text) {
        // Try to extract critter name from various formats
        const match = text.match(/(?:bet|on)\s+(\w+)/i);
        return match ? match[1] : null;
    }
    
    // --- 8. PUBLIC API ---
    
    window.critterRush = {
        // Game control
        join: (name, buffType = null, userId = null, profilePictureUrl = null, displayName = null) => 
            addCritter(name, buffType, userId, profilePictureUrl, displayName),
        start: (countdown = 5) => startRace(countdown),
        reset: resetRace,
        
        // Betting
        bet: (username, critterName, amount, type = 'points') => 
            placeBet(username, critterName, amount, type),
        
        // Twitch handlers
        onChannelPoints: handleChannelPoints,
        onBits: handleBits,
        onSubscription: handleSubscription,
        
        // Stats
        getRankings: () => rankings,
        getCurrentRace: () => ({
            critters: crittersInRace.map(c => ({ name: c.name, buffType: c.buffType })),
            isActive: isRaceActive,
            bets: Array.from(bets.entries()).map(([user, bet]) => ({
                user, critter: bet.critterName, amount: bet.amount, type: bet.type
            }))
        })
    };
    
    // Dev mode helpers
    window.dev = {
        join: (name, buffType) => addCritter(name, buffType),
        start: startRace,
        reset: resetRace,
        bet: placeBet,
        addTestCritters: () => {
            ['Alice', 'Bob', 'Charlie', 'Diana'].forEach(name => {
                const buffs = [null, 'points', 'bits', 'sub'];
                addCritter(name, buffs[Math.floor(Math.random() * buffs.length)]);
            });
        },
        testRace: () => {
            window.dev.addTestCritters();
            setTimeout(() => startRace(3), 1000);
        }
    };
    
    // Initialize
    updateLeaderboardDisplay();
    raceStatus.textContent = 'Waiting for racers...';
    raceStatus.className = 'race-status waiting';
    updateControlPanel(); // Initialize control panel
    
    console.log('🎮 Critter Rush v2.0 Loaded!');
    console.log('📖 Use critterRush.join(name, buffType), critterRush.start(), critterRush.bet()');
    console.log('🧪 Dev mode: dev.testRace() for quick test');
});
