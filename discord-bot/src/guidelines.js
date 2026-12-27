const { ActionRowBuilder, StringSelectMenuBuilder } = require('discord.js');
const { v2, panelMessage } = require('./lib');
const { strikeText } = require('./protection');

const emojis = require('./emojis');

const RULES = {
  community: ['Community and Chat', [
    '**Respect everyone**\n- No harassment, bullying, threats or hate speech\n- Banter stops the moment someone asks\n- Take arguments out of public channels',
    '**Keep chat clean**\n- No spam, flooding, mass mentions, excessive caps or emoji walls\n- Use each channel for its purpose',
    '**No advertising**\n- No server invites or unwanted DM promotion\n- Ask staff before sharing your own work',
  ]],
  safety: ['Safety and Content', [
    '**Content**\n- No NSFW, gore or shocking content outside age-restricted channels\n- Nothing sexual involving minors, ever\n- Names and profile pictures must be appropriate',
    '**Stay safe**\n- No scams, phishing links or malicious files\n- Never share anyone\'s personal information\n- Do not impersonate members or staff',
  ]],
  staff: ['Staff, Terms and Strikes', [
    "**Staff and Discord**\n- Follow staff instructions\n- Follow Discord's Terms of Service, including the minimum age\n- Do not evade mutes or bans\n- Report problems and appeal through a support ticket",
    null,
  ]],
};

function panel() {
  const menu = new StringSelectMenuBuilder().setCustomId('guide:pick').setPlaceholder('Choose an option')
    .addOptions(Object.entries(RULES).map(([value, [label]]) => {
      const emoji = emojis.find({ community: 'hearts', safety: 'ghost', staff: 'rose' }[value]);
      return { value, label, ...(emoji ? { emoji: { id: emoji.id } } : {}) };
    }));
  return panelMessage('Server Guidelines', [
    'Welcome. These guidelines keep the server friendly and safe for everyone.',
    'Pick a section from the menu below to read it. By staying in this server you agree to follow all of them.',
  ].join('\n\n'), { banner: true, rows: [new ActionRowBuilder().addComponents(menu)] });
}

async function handle(i) {
  const [title, body] = RULES[i.values[0]] ?? RULES.community;
  await i.reply(v2(title, body.map((part) => part ?? strikeText()), { ephemeral: true }));
  await i.message.edit({ ...panel(), attachments: [] }); // resets the dropdown
}

module.exports = { panel, handle };
