# Setup
1. Install Node.js 18 or newer.
2. In the Discord Developer Portal > Bot, turn on **Server Members Intent** and **Message Content Intent**.
3. Invite with scopes `bot` + `applications.commands` and the Administrator permission.
4. Put the bot's role near the top of the role list (needed to ban, time out and honeypot).
5. Open `.env` and fill it in.
6. `npm install` then `npm start`.

# Use outside your server
Developer Portal > Installation: tick **User Install** (scope `applications.commands`), save, then open the install link and add it to your account. Restart Discord.

# In Discord
- Action gifs load by themselves. To use your own, drop them into assets/gifs/kiss/ and so on.
- `/sensitivity`, `/strikes`, `/clearstrikes`. Re-run `/setup panel:guidelines` to show the strike rules.
- The bot needs View Audit Log for anti-nuke.
- `/giveaway start`, `end`, `reroll`, `list`.
- `/setuplogs` first (ticket transcripts go to ticket-logs).
- `/setup panel:` honeypot, guidelines, support or colours, run in the channel you want.
- Welcomes: put the channel ID in `WELCOME_CHANNEL_ID` in `.env` and restart, or run `/welcome` in the channel. `/welcome` also previews the card.
- `/ping` and `/avatar`.
- Colour roles: the bot needs Manage Roles and its role above the colour roles.

Staff with Manage Server are exempt from the honeypot, so test it with a normal account.

# Chat revive
Set REVIVE_ROLE_ID (and ideally REVIVE_CHANNEL_ID) in .env, then restart. It posts every 6 hours; `/revive` posts one now. The bot needs Manage Roles with its role above the revive role.
