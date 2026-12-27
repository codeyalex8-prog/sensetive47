const fs = require('fs');
const path = require('path');
const {
  ContainerBuilder, TextDisplayBuilder, SeparatorBuilder, SectionBuilder,
  ThumbnailBuilder, MessageFlags, MediaGalleryBuilder, MediaGalleryItemBuilder, AttachmentBuilder,
} = require('discord.js');

const emojis = require('./emojis');

const FILE = path.join(__dirname, '..', 'data.json');
let db = {};
if (fs.existsSync(FILE)) db = JSON.parse(fs.readFileSync(FILE, 'utf8'));

let timer;
function flush() {
  clearTimeout(timer);
  timer = null;
  fs.writeFileSync(FILE + '.tmp', JSON.stringify(db));
  fs.renameSync(FILE + '.tmp', FILE);
}
function save() { if (!timer) timer = setTimeout(flush, 2000); }
function guildData(id) {
  return (db[id] ??= { logs: {}, honeypot: null, welcome: null, xp: {}, warns: {} });
}

const text = (s) => new TextDisplayBuilder().setContent(String(s).slice(0, 3900) || '\u200b');

// Builds a Components V2 message payload
function v2(title, body, { color = 0x5865f2, thumb, rows = [], ephemeral = false, mentions } = {}) {
  const c = new ContainerBuilder().setAccentColor(0x6b6b6b);
  const head = text(`## ${emojis.forTitle(title)}${title}`);
  const sections = [body].flat(); // an array of sections gets dividers between them
  if (thumb) {
    c.addSectionComponents(new SectionBuilder()
      .addTextDisplayComponents(head, text(sections.shift()))
      .setThumbnailAccessory(new ThumbnailBuilder().setURL(thumb)));
  } else {
    c.addTextDisplayComponents(head);
  }
  for (const part of sections) {
    c.addSeparatorComponents(new SeparatorBuilder());
    c.addTextDisplayComponents(text(part));
  }
  if (rows.length) c.addActionRowComponents(...rows);
  return {
    components: [c],
    flags: ephemeral ? MessageFlags.IsComponentsV2 | MessageFlags.Ephemeral : MessageFlags.IsComponentsV2,
    allowedMentions: mentions ?? { parse: [] },
  };
}

const LOG_TYPES = ['moderation', 'message', 'voice', 'join-leave', 'role', 'ban', 'ticket', 'bot'];

async function log(guild, type, title, body, color = 0x2b2d31) {
  const id = guildData(guild.id).logs[type];
  const channel = id && guild.channels.cache.get(id);
  if (!channel) return;
  await channel.send(v2(title, `${body}\n-# <t:${Math.floor(Date.now() / 1000)}:f>`, { color }))
    .catch((e) => console.error('log failed:', e.message));
}

const asset = (name) => path.join(__dirname, '..', 'assets', name);
const gallery = (name) => new MediaGalleryBuilder().addItems(new MediaGalleryItemBuilder().setURL(`attachment://${name}`));

// Grey panel. Banner (optional), text, dropdown and footer all sit in one box
function panelMessage(title, body, { rows = [], banner = false } = {}) {
  const msg = v2(title, body);
  const box = msg.components[0];
  if (banner) box.spliceComponents(0, 0, gallery('banner.png'));
  if (rows.length) box.addActionRowComponents(...rows);
  box.addMediaGalleryComponents(gallery('footer.png'));
  const files = banner ? ['banner.png', 'footer.png'] : ['footer.png'];
  msg.files = files.map((n) => new AttachmentBuilder(asset(n), { name: n }));
  return msg;
}

module.exports = { asset, gallery, panelMessage, guildData, save, flush, v2, text, log, LOG_TYPES };
