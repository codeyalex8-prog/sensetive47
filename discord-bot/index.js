require('./src/env');
const { Client, GatewayIntentBits: I, Partials, Events } = require('discord.js');
const { guildData, save, flush, v2, log, asset } = require('./src/lib');
const commands = require('./src/commands');
const tickets = require('./src/tickets');
const colours = require('./src/colours');
const guidelines = require('./src/guidelines');
const revive = require('./src/revive');
const emojis = require('./src/emojis');
const giveaway = require('./src/giveaway');
const { honeypot, automod, antiRaid, antiNuke, raidTick, removedByBot } = require('./src/protection');
const { welcomeMessage, welcomeChannel } = require('./src/welcome');

const client = new Client({
  intents: [I.Guilds, I.GuildMembers, I.GuildModeration, I.GuildMessages, I.MessageContent, I.GuildVoiceStates, I.GuildExpressions],
  partials: [Partials.Message, Partials.GuildMember],
});
const byName = new Map(commands.map((c) => [c.data.name, c]));
const register = (guild) => guild.commands.set(commands.filter((c) => !c.global).map((c) => c.data.toJSON()));

// Every listener goes through here so one error never crashes the bot
function on(event, fn) {
  client.on(event, async (...args) => {
    try { await fn(...args); } catch (e) {
      console.error(event, e);
      const guild = args[0]?.guild ?? args[1]?.guild;
      if (guild) await log(guild, 'bot', 'Error', `**${event}:** ${e.message}`, 0xed4245);
    }
  });
}

emojis.init(client);

on(Events.ClientReady, async () => {
  await client.application.commands.set(commands.filter((c) => c.global).map((c) => c.data.toJSON()));
  // Set the profile picture once (Discord rate limits avatar changes)
  const file = asset('avatar.png');
  const hash = require('crypto').createHash('md5').update(require('fs').readFileSync(file)).digest('hex');
  if (guildData('bot').avatar !== hash) {
    await client.user.setAvatar(file).then(() => { guildData('bot').avatar = hash; save(); })
      .catch((e) => console.error('avatar:', e.message));
  }
  for (const guild of client.guilds.cache.values()) {
    await register(guild);
    if (!welcomeChannel(guild)) console.warn(`No welcome channel for ${guild.name}. Set WELCOME_CHANNEL_ID in .env or run /welcome.`);
    await log(guild, 'bot', 'Bot online', `Logged in as ${client.user.tag}`, 0x57f287);
  }
  console.log(`Ready as ${client.user.tag}`);
  await giveaway.tick(client);
  setInterval(() => {
    giveaway.tick(client);
    revive.tick(client).catch((e) => console.error('revive:', e.message));
    raidTick(client).catch((e) => console.error('raid:', e.message));
  }, 15_000);
});
on(Events.GuildCreate, register);

on(Events.InteractionCreate, async (i) => {
  // Global action commands also run in DMs and in servers the bot is not in
  const global = i.isChatInputCommand() && byName.get(i.commandName)?.global;
  if (!i.inCachedGuild() && !global) return;
  try {
    if (i.isChatInputCommand()) {
      await byName.get(i.commandName)?.run(i);
      if (i.inCachedGuild()) await log(i.guild, 'bot', 'Command used', `<@${i.user.id}> ran \`/${i.commandName}\``);
    } else if (i.customId?.startsWith('ticket:')) {
      await tickets.handle(i);
    } else if (i.customId?.startsWith('gw:')) {
      await giveaway.enter(i);
    } else if (i.customId?.startsWith('revive:')) {
      await revive.button(i);
    } else if (i.customId === 'guide:pick') {
      await guidelines.handle(i);
    } else if (i.customId === 'colour:pick') {
      await colours.handle(i);
    }
  } catch (e) {
    const msg = v2('Something went wrong', 'Check my permissions and role position.', { ephemeral: !i.deferred });
    await (i.deferred || i.replied ? i.followUp(msg) : i.reply(msg)).catch(() => {});
    throw e;
  }
});

const xpCooldown = new Map();
async function addXp(msg) {
  const key = `${msg.guildId}:${msg.author.id}`;
  if (Date.now() - (xpCooldown.get(key) ?? 0) < Number(process.env.XP_COOLDOWN_SECONDS || 60) * 1000) return;
  xpCooldown.set(key, Date.now());
  const x = (guildData(msg.guildId).xp[msg.author.id] ??= { level: 0, xp: 0 });
  const min = Number(process.env.XP_MIN || 15);
  const max = Math.max(min, Number(process.env.XP_MAX || 25));
  x.xp += min + Math.floor(Math.random() * (max - min + 1));
  const need = 5 * x.level ** 2 + 50 * x.level + 100;
  if (x.xp >= need) {
    x.xp -= need;
    x.level += 1;
    const channel = msg.guild.channels.cache.get((process.env.LEVEL_CHANNEL_ID || '').trim()) ?? msg.channel;
    save();
    await channel.send(v2('Level up', `Nice work <@${msg.author.id}>, you have reached **level ${x.level}**.\n-# Use /rank to check your progress.`, { mentions: { users: [msg.author.id] } }));
  }
  save();
}

on(Events.MessageCreate, async (msg) => {
  if (!msg.inGuild() || msg.author.bot || msg.system || !msg.member) return;
  if (await honeypot(msg)) return;
  if (await automod(msg)) return;
  await addXp(msg);
});

on(Events.MessageUpdate, async (old, msg) => {
  if (!msg.guild || msg.partial || msg.author.bot || old.content === msg.content) return;
  await log(msg.guild, 'message', 'Message edited', `<@${msg.author.id}> in <#${msg.channelId}> · [jump](${msg.url})\n**Before:** ${(old.content ?? '*unknown*').slice(0, 1500)}\n**After:** ${msg.content.slice(0, 1500)}`, 0xfee75c);
  if (msg.member) await automod(msg, { countSpam: false });
});
on(Events.MessageDelete, async (msg) => {
  if (!msg.guild || msg.author?.bot || removedByBot.has(msg.id)) return;
  const files = msg.attachments?.map((a) => a.name).join(', ');
  await log(msg.guild, 'message', 'Message deleted', `${msg.author ? `<@${msg.author.id}>` : 'Unknown user'} in <#${msg.channelId}>\n${(msg.content || '*content not cached*').slice(0, 3000)}${files ? `\n${files}` : ''}`, 0xed4245);
});
on(Events.MessageBulkDelete, async (messages, channel) => {
  await log(channel.guild, 'message', 'Bulk delete', `${messages.size} messages in ${channel}`, 0xed4245);
});

on(Events.GuildAuditLogEntryCreate, antiNuke);

on(Events.VoiceStateUpdate, async (a, b) => {
  if (a.channelId === b.channelId) return;
  const what = !a.channelId ? `joined <#${b.channelId}>` : !b.channelId ? `left <#${a.channelId}>` : `moved <#${a.channelId}> → <#${b.channelId}>`;
  await log(b.guild, 'voice', 'Voice', `<@${b.id}> ${what}`);
});

on(Events.GuildMemberAdd, async (m) => {
  await log(m.guild, 'join-leave', 'Member joined', `<@${m.id}> (${m.user.tag})\nAccount created <t:${Math.floor(m.user.createdTimestamp / 1000)}:R>`, 0x57f287);
  if (await antiRaid(m)) return;
  const channel = welcomeChannel(m.guild);
  if (channel) await channel.send(await welcomeMessage(m));
});
on(Events.GuildMemberRemove, async (m) => {
  await log(m.guild, 'join-leave', 'Member left', `<@${m.id}> (${m.user?.tag ?? 'unknown'})`, 0xed4245);
});
on(Events.GuildMemberUpdate, async (old, m) => {
  if (old.partial) return;
  const added = m.roles.cache.filter((r) => !old.roles.cache.has(r.id));
  const removed = old.roles.cache.filter((r) => !m.roles.cache.has(r.id));
  if (!added.size && !removed.size) return;
  await log(m.guild, 'role', 'Roles changed', `<@${m.id}>${added.size ? `\n**Added:** ${added.map(String).join(' ')}` : ''}${removed.size ? `\n**Removed:** ${removed.map(String).join(' ')}` : ''}`);
});
on(Events.GuildBanAdd, (ban) => log(ban.guild, 'ban', 'User banned', `<@${ban.user.id}> (${ban.user.tag})`, 0xed4245));
on(Events.GuildBanRemove, (ban) => log(ban.guild, 'ban', 'User unbanned', `<@${ban.user.id}> (${ban.user.tag})`, 0x57f287));

for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => { flush(); process.exit(0); });
client.on(Events.Error, (e) => console.error(e));
if (!process.env.DISCORD_TOKEN) {
  console.error('Add DISCORD_TOKEN to .env, then start again.');
  process.exit(1);
}
process.on('unhandledRejection', (e) => console.error(e));
client.login(process.env.DISCORD_TOKEN);
