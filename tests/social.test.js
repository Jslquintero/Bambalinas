import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createSocialModule } from '../modules/social/index.js';
import { defaultSocial, migrateSocial, resolveSocialDesign, resolveSocialLayout, bambalinasChannel, bambalinasChannelId, bambalinasWebsiteChannel, bambalinasWebsiteChannelId, isFixedSocialChannel, validateSocial, socialOutputPath } from '../modules/social/config.js';
import { socialCardCss, socialCustomCss } from '../modules/social/css.js';

test('social migrates the previous support banner identifiers', () => {
  const legacy = {
    ...defaultSocial,
    channels: [
      { ...bambalinasChannel(), id: 'stream-buddy', platform: 'streambuddy', label: 'Stream Buddy' },
      { id: 'instagram', platform: 'instagram', label: 'Instagram', handle: '@tuusuario', url: '', color: '#e1306c', enabled: true, image: '' },
    ],
  };
  const migrated = migrateSocial(legacy);
  assert.equal(migrated.channels[0].id, bambalinasChannelId);
  assert.equal(migrated.channels[0].platform, 'bambalinas');
  assert.equal(migrated.channels[0].label, 'Discord oficial');
  assert.equal(migrated.channels.filter(channel => channel.id === bambalinasChannelId).length, 1);
  assert.equal(migrated.channels[1].id, bambalinasWebsiteChannelId);
  assert.equal(migrated.channels.filter(channel => channel.id === bambalinasWebsiteChannelId).length, 1);
  assert.equal(migrated.channels[2].id, 'instagram');
});

test('social validates channel rotations, platforms and safe links', () => {
  assert.deepEqual(validateSocial(defaultSocial), defaultSocial);
  assert.deepEqual(
    validateSocial({ channels: defaultSocial.channels }),
    defaultSocial,
  );
  const custom = {
    ...defaultSocial,
    heading: 'MIS REDES',
    interval: 12,
    autoHide: true,
    visibleSeconds: 12,
    hiddenSeconds: 300,
    width: 520,
    animation: 'flip',
    random: true,
    channels: [
      { id: 'ig', platform: 'instagram', label: 'Mi Instagram', handle: '@yo', url: 'https://instagram.com/yo', color: '#e1306c', enabled: true, image: '' },
      { id: 'tw', platform: 'twitch', label: 'Twitch', handle: 'micanal', url: '', color: '#9146ff', enabled: false, image: '' },
    ],
  };
  assert.deepEqual(validateSocial(custom), custom);
  assert.throws(() => validateSocial({ ...custom, interval: 1 }));
  assert.throws(() => validateSocial({ ...custom, autoHide: 'yes' }));
  assert.throws(() => validateSocial({ ...custom, visibleSeconds: 0 }));
  assert.throws(() => validateSocial({ ...custom, visibleSeconds: 301 }));
  assert.throws(() => validateSocial({ ...custom, hiddenSeconds: 0 }));
  assert.throws(() => validateSocial({ ...custom, hiddenSeconds: 3601 }));
  assert.throws(() => validateSocial({ ...custom, width: 1000 }));
  assert.throws(() => validateSocial({ ...custom, animation: 'spin' }));
  assert.throws(() => validateSocial({ ...custom, textAnimation: 'spin' }));
  assert.throws(() => validateSocial({ ...custom, textAnimationDuration: 2001 }));
  assert.throws(() => validateSocial({ ...custom, fontFamily: 'url(https://example.com/font.css)' }));
  assert.equal(validateSocial({ ...custom, position: 'middle' }).position, undefined);
  assert.equal(validateSocial({ ...defaultSocial, channels: custom.channels, iconGlow: true }).iconGlow, true);
  assert.equal(validateSocial({ ...custom, showIconBackdrop: true }).showIconBackdrop, undefined);
  assert.equal(validateSocial({ ...custom, fontWeight: '900' }).fontWeight, '900');
  assert.throws(() => validateSocial({ ...custom, fontWeight: '500' }));
  assert.equal(validateSocial({ ...custom, fontSize: 24 }).fontSize, 24);
  assert.throws(() => validateSocial({ ...custom, fontSize: 9 }));
  assert.throws(() => validateSocial({ ...custom, fontSize: 65 }));
  assert.equal(migrateSocial({ ...defaultSocial, fontWeight: 800 }).fontWeight, '800');
  assert.equal(migrateSocial({ ...defaultSocial, fontWeight: 'bold' }).fontWeight, '700');
  assert.equal(migrateSocial({ ...defaultSocial, fontSize: 120 }).fontSize, 16);
  assert.throws(() => validateSocial({ ...custom, iconGlow: 'yes' }));
  assert.throws(() => validateSocial({ ...custom, channels: [{ ...custom.channels[0], layout: 'unknown' }] }));
  assert.throws(() => validateSocial({ ...custom, channels: [{ ...custom.channels[0], design: { width: 1000 } }] }));
  assert.throws(() => validateSocial({ ...custom, heading: 'dos\nlíneas' }));
  assert.throws(() => validateSocial({ ...custom, channels: [] }));
  assert.throws(() => validateSocial({ ...custom, channels: [{ ...custom.channels[0], platform: 'myspace' }] }));
  assert.throws(() => validateSocial({ ...custom, channels: [{ ...custom.channels[0], url: 'javascript:alert(1)' }] }));
  const website = { ...custom.channels[0], platform: 'website', url: 'example.com/pagina?desde=directo' };
  assert.equal(validateSocial({ ...custom, channels: [{ ...website, label: undefined }] }).channels[0].label, '');
  assert.equal(validateSocial({ ...custom, channels: [website] }).channels[0].url, 'https://example.com/pagina?desde=directo');
  assert.throws(() => validateSocial({ ...custom, channels: [{ ...website, url: 'https://user:pass@example.com' }] }));
  assert.throws(() => validateSocial({ ...custom, channels: [{ ...custom.channels[0], color: 'red' }] }));
  assert.throws(() => validateSocial({ ...custom, channels: [custom.channels[0], custom.channels[0]] }));
  assert.throws(() => validateSocial({ ...custom, channels: Array.from({ length: 26 }, (_, index) => ({ ...custom.channels[0], id: 'red-' + index })) }));
});

test('social auto-hide defaults for old configs and validates its ranges', () => {
  const legacy = { ...defaultSocial };
  delete legacy.autoHide;
  delete legacy.visibleSeconds;
  delete legacy.hiddenSeconds;
  const migrated = validateSocial(legacy);
  assert.equal(migrated.autoHide, false);
  assert.equal(migrated.visibleSeconds, 10);
  assert.equal(migrated.hiddenSeconds, 120);
  assert.equal(validateSocial({ ...migrated, autoHide: true, visibleSeconds: 1, hiddenSeconds: 3600 }).visibleSeconds, 1);
  assert.equal(validateSocial({ ...migrated, autoHide: true, visibleSeconds: 300, hiddenSeconds: 1 }).hiddenSeconds, 1);
});

test('social keeps the Bambalinas banners first and only preserves their enabled state', () => {
  const legacy = {
    ...defaultSocial,
    channels: defaultSocial.channels.filter(channel => !isFixedSocialChannel(channel)),
  };
  const migrated = migrateSocial(legacy);
  assert.equal(migrated.channels[0].id, bambalinasChannelId);
  assert.equal(migrated.channels[0].enabled, true);
  assert.equal(migrated.channels[0].label, 'Discord oficial');
  assert.equal(migrated.channels[0].handle, 'discord.gg/bt6MUpyXdQ');
  assert.equal(migrated.channels[0].url, 'https://discord.gg/bt6MUpyXdQ');
  assert.equal(migrated.channels[0].design.heading, 'Bambalinas');
  assert.equal(migrated.channels[0].design.cardShadow, false);
  assert.equal(resolveSocialDesign(migrated, migrated.channels[0]).showUrl, false);
  assert.equal(migrated.channels[1].id, bambalinasWebsiteChannelId);
  assert.equal(migrated.channels[1].platform, 'bambalinas');
  assert.equal(migrated.channels[1].enabled, true);
  assert.equal(migrated.channels[1].label, 'Bambalinas');
  assert.equal(migrated.channels[1].handle, 'bambalinas.site');
  assert.equal(migrated.channels[1].url, 'https://bambalinas.site/');
  assert.equal(migrated.channels[1].design.heading, '');
  assert.equal(migrated.channels[1].design.cardShadow, false);
  assert.equal(resolveSocialDesign(migrated, migrated.channels[1]).showUrl, false);

  const disabled = {
    ...legacy,
    channels: [
      { ...bambalinasChannel(false), label: 'Cambiado', design: { heading: 'OTRO TEXTO', cardShadow: true } },
      { ...bambalinasWebsiteChannel(false), label: 'Cambiado', design: { heading: 'OTRO TEXTO', cardShadow: true } },
      ...legacy.channels,
    ],
  };
  const restored = migrateSocial(disabled);
  assert.equal(restored.channels[0].id, bambalinasChannelId);
  assert.equal(restored.channels[0].enabled, false);
  assert.equal(restored.channels[0].label, 'Discord oficial');
  assert.equal(restored.channels[0].design.heading, 'Bambalinas');
  assert.equal(restored.channels[0].design.cardShadow, false);
  assert.equal(restored.channels[1].id, bambalinasWebsiteChannelId);
  assert.equal(restored.channels[1].enabled, false);
  assert.equal(restored.channels[1].label, 'Bambalinas');
  assert.equal(restored.channels[1].design.heading, '');
  assert.equal(restored.channels[1].design.cardShadow, false);
});

test('social accepts new platforms, icon sizes and custom CSS', () => {
  const personalized = {
    ...defaultSocial,
    animation: 'float',
    layout: 'slim',
    style: 'glass',
    borderStyle: 'dashed',
    borderOpacity: 40,
    borderWidth: 2,
    borderEffect: 'rgb',
    cornerStyle: 'square',
    iconSize: 64,
    iconPadding: 12,
    textShadow: true,
    cardShadow: false,
    shadowColor: '#101010',
    customCss: { glass: '.social-card { border-radius: 44px; }' },
    cssEnabled: true,
    cssTemplates: [{ id: 'mi-tema', name: 'Mi tema', css: '.social-card { border-radius: 44px; }' }],
    channels: [
      { id: 'linkedin', platform: 'linkedin', label: 'LinkedIn', handle: '/yo', url: 'https://linkedin.com/in/yo', color: '#0a66c2', enabled: true, image: '/social-assets/' + 'a'.repeat(64) + '.png' },
      { id: 'bluesky', platform: 'bluesky', label: 'Bluesky', handle: '@yo', url: '', color: '#1185fe', enabled: false, image: '' },
      { id: 'dribbble', platform: 'dribbble', label: 'Dribbble', handle: '', url: '', color: '#ea4c89', enabled: true, image: '' },
    ],
  };
  assert.deepEqual(validateSocial(personalized), personalized);
  assert.equal(personalized.channels.length, 3);
  for (const layout of ['pill', 'stacked', 'banner', 'announcement', 'ticker', 'ribbon']) {
    assert.equal(validateSocial({ ...personalized, layout }).layout, layout);
  }
  assert.equal(migrateSocial({ ...defaultSocial, iconSize: 380 }).iconSize, 56);
  assert.equal(migrateSocial({ ...defaultSocial, iconSize: 64 }).iconSize, 64);
  assert.deepEqual(migrateSocial({ ...defaultSocial, style: 'retro', customCss: '.social-card { color: red; }' }).customCss, { retro: '.social-card { color: red; }' });
  assert.throws(() => validateSocial({ ...personalized, iconSize: 23 }));
  assert.throws(() => validateSocial({ ...personalized, iconSize: 97 }));
  assert.equal(validateSocial({ ...personalized, iconPadding: 0 }).iconPadding, 0);
  assert.equal(validateSocial({ ...personalized, iconPadding: 24 }).iconPadding, 24);
  assert.throws(() => validateSocial({ ...personalized, iconPadding: -1 }));
  assert.throws(() => validateSocial({ ...personalized, iconPadding: 25 }));
  assert.throws(() => validateSocial({ ...personalized, iconPadding: 1.5 }));
  assert.equal(migrateSocial({ ...defaultSocial, showIconBackdrop: true }).showIconBackdrop, undefined);
  assert.throws(() => validateSocial({ ...personalized, customCss: '.social-card { color: red; }' }));
  assert.throws(() => validateSocial({ ...personalized, customCss: { inventado: '.x{}' } }));
  assert.throws(() => validateSocial({ ...personalized, customCss: { glass: 42 } }));
  assert.throws(() => validateSocial({ ...personalized, customCss: { glass: 'x'.repeat(12001) } }));
  assert.throws(() => validateSocial({ ...personalized, cssEnabled: 'yes' }));
  assert.throws(() => validateSocial({ ...personalized, cssTemplates: [{ id: 'x', name: '', css: '.x{}' }] }));
  assert.throws(() => validateSocial({ ...personalized, cssTemplates: [{ id: 'x', name: 'Vacía', css: '   ' }] }));
  assert.throws(() => validateSocial({ ...personalized, cssTemplates: [{ id: 'x', name: 'Uno', css: 'x'.repeat(12001) }] }));
  assert.throws(() => validateSocial({ ...personalized, cssTemplates: Array.from({ length: 21 }, (_, index) => ({ id: 't-' + index, name: 'Tema ' + index, css: '.x{}' })) }));
  assert.throws(() => validateSocial({ ...personalized, animation: 'spin' }));
  assert.throws(() => validateSocial({ ...personalized, layout: 'default' }));
  assert.throws(() => validateSocial({ ...personalized, style: 'blur' }));
  assert.throws(() => validateSocial({ ...personalized, borderStyle: 'wave' }));
  assert.throws(() => validateSocial({ ...personalized, cornerStyle: 'oval' }));
  assert.throws(() => validateSocial({ ...personalized, borderEffect: 'rainbow' }));
  assert.throws(() => validateSocial({ ...personalized, borderOpacity: 101 }));
  assert.throws(() => validateSocial({ ...personalized, borderWidth: 9 }));
  assert.throws(() => validateSocial({ ...personalized, imageWidth: 79 }));
  assert.throws(() => validateSocial({ ...personalized, imageHeight: 901 }));
  assert.throws(() => validateSocial({ ...personalized, imageFit: 'stretch' }));
  assert.throws(() => validateSocial({ ...personalized, imageCorners: 'diagonal' }));
  assert.throws(() => validateSocial({ ...personalized, imageOffsetX: 51 }));
  assert.throws(() => validateSocial({ ...personalized, imageZoom: 99 }));
  assert.throws(() => validateSocial({ ...personalized, channels: [{ ...personalized.channels[0], image: 'https://example.com/foto.png' }] }));
  assert.equal(validateSocial({ ...personalized, layout: 'photo-left' }).layout, 'photo-left');
  assert.equal(validateSocial({ ...personalized, imageCorners: 'custom', imageRadiusTL: 80 }).imageRadiusTL, 80);
  assert.throws(() => validateSocial({ ...personalized, textShadow: 'yes' }));
  assert.throws(() => validateSocial({ ...personalized, cardShadow: 'yes' }));
  assert.throws(() => validateSocial({ ...personalized, textEffect: 'hologram' }));
  assert.throws(() => validateSocial({ ...personalized, textEffectColor2: 'red' }));
  assert.throws(() => validateSocial({ ...personalized, shadowColor: 'red' }));
});

test('social card CSS reflects the current design and keeps one snippet per visual theme', () => {
  const config = validateSocial({
    ...defaultSocial,
    style: 'aurora',
    layout: 'pill',
    width: 519,
    radius: 38,
    customCss: { aurora: '.social-card { outline: 2px solid red; }', noir: '.social-card { color: white; }' },
    cssTemplates: [{ id: 'tema', name: 'Tema guardado', css: '.social-card { padding: 2em; }' }],
  });
  const channel = config.channels.find(item => item.platform === 'instagram');
  const css = socialCardCss(config, channel);
  assert.match(css, /Tema visual «Aurora»/);
  assert.match(css, /--social-radius: 38px;/);
  assert.match(css, /--social-width: 519px;/);
  assert.match(css, /\.social-card \{ outline: 2px solid red; \}/);
  assert.doesNotMatch(css, /color: white/);
  assert.equal(socialCustomCss({ ...config, style: 'noir' }), '.social-card { color: white; }');
  assert.equal(socialCustomCss({ ...config, style: 'clean' }), '');
  assert.match(socialCardCss({ ...config, cssEnabled: false }, channel), /CSS personalizado desactivado/);
  assert.doesNotMatch(socialCardCss(config, channel, false), /outline: 2px solid red/);
});

test('social stores uploaded photos and rejects external image references', t => {
  const dataDir = fs.mkdtempSync(path.resolve('tests/scratch-social-photo-'));
  const module = createSocialModule({ dataDir, changed() {}, log() {} });
  t.after(() => { module.close(); fs.rmSync(dataDir, { recursive: true, force: true }); });
  const png = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/p9sAAAAASUVORK5CYII=';
  const upload = module.assets.upload({ data: 'data:image/png;base64,' + png });
  assert.match(upload.image, /^\/social-assets\/[a-f0-9]{64}\.png$/);
  assert.equal(module.assets.read(upload.image.split('/').pop()).mime, 'image/png');
  const config = module.state().config;
  const channels = config.channels.map(channel => channel.platform === 'instagram' ? { ...channel, image: upload.image } : channel);
  const instagram = channels.find(channel => channel.platform === 'instagram');
  module.save({ ...config, channels, layout: 'photo-left' });
  assert.equal(module.state().config.channels.find(channel => channel.platform === 'instagram').image, upload.image);
  assert.throws(() => module.save({ ...config, channels: [{ ...instagram, image: 'https://example.com/foto.png' }] }), /Foto de red inválida/);
  assert.throws(() => module.save({ ...config, channels: [{ ...instagram, image: '/social-assets/no-existe.png' }] }), /Foto de red inválida/);
  const customChannel = { ...instagram, id: 'custom-photo', platform: 'custom', icon: upload.image };
  const custom = { ...config, channels: [customChannel], layout: 'custom', image: upload.image, imagePositionY: 100, cornerStyle: 'custom', radiusTR: 0 };
  module.save(custom);
  const reopened = createSocialModule({ dataDir });
  t.after(() => reopened.close());
  assert.equal(reopened.state().config.image, upload.image);
  assert.equal(reopened.state().config.channels.find(channel => channel.id === 'custom-photo').icon, upload.image);
  assert.equal(reopened.state().config.imagePositionY, 100);
  assert.equal(reopened.state().config.radiusTR, 0);
  assert.throws(() => module.save({ ...custom, image: 'https://example.com/foto.png' }), /Foto de red inválida/);
  assert.throws(() => module.save({ ...custom, channels: [{ ...customChannel, icon: 'https://example.com/icono.png' }] }), /Icono de red inválido/);
  assert.throws(() => module.save({ ...custom, imagePositionY: 101 }), /imagePositionY/);
});

test('social saves rotations atomically and restores them after restart', t => {
  const dataDir = fs.mkdtempSync(path.resolve('tests/scratch-social-'));
  let changes = 0;
  const context = { dataDir, changed() { changes++; }, log() {} };
  const module = createSocialModule(context);
  t.after(() => {
    module.close();
    for (const name of fs.readdirSync(dataDir)) fs.unlinkSync(path.join(dataDir, name));
    fs.rmdirSync(dataDir);
  });
  assert.equal(module.state().url, socialOutputPath);
  assert.equal(module.state().config.enabled, true);
  const customizableIndex = defaultSocial.channels.findIndex(channel => !isFixedSocialChannel(channel));
  const design = {
    ...defaultSocial,
    heading: 'SÍGUEME',
    interval: 8,
    autoHide: true,
    visibleSeconds: 15,
    hiddenSeconds: 600,
    animation: 'bounce',
    textAnimation: 'blur',
    textAnimationDuration: 950,
    fontFamily: 'google:' + 'a'.repeat(24),
    fontWeight: '600',
    fontSize: 24,
    layoutMode: 'shared',
    channels: defaultSocial.channels.map((channel, index) => ({
      ...channel,
      handle: '@canal' + index,
      ...(index === customizableIndex ? { layout: 'photo-right', design: { width: 620, imageFit: 'contain', customCss: {} } } : {}),
    })),
  };
  const before = module.state().revision;
  module.save(design);
  assert.ok(changes > 0);
  assert.ok(module.state().revision > before);
  assert.equal(module.state().config.heading, 'SÍGUEME');
  assert.equal(module.state().config.autoHide, true);
  assert.equal(module.state().config.visibleSeconds, 15);
  assert.equal(module.state().config.hiddenSeconds, 600);
  assert.equal(module.state().config.channels[customizableIndex].handle, '@canal' + customizableIndex);
  assert.throws(() => module.save({ ...design, interval: 0 }));
  assert.equal(module.state().config.interval, 8);

  const reopened = createSocialModule(context);
  t.after(() => reopened.close());
  assert.equal(reopened.state().config.animation, 'bounce');
  assert.equal(reopened.state().config.autoHide, true);
  assert.equal(reopened.state().config.visibleSeconds, 15);
  assert.equal(reopened.state().config.hiddenSeconds, 600);
  assert.equal(reopened.state().config.textAnimation, 'blur');
  assert.equal(reopened.state().config.textAnimationDuration, 950);
  assert.equal(reopened.state().config.fontFamily, design.fontFamily);
  assert.equal(reopened.state().config.fontWeight, '600');
  assert.equal(reopened.state().config.fontSize, 24);
  assert.equal(reopened.state().config.position, undefined);
  assert.equal(reopened.state().config.iconGlow, false);
  assert.equal(reopened.state().config.layoutMode, undefined);
  assert.equal(resolveSocialLayout(reopened.state().config, reopened.state().config.channels[customizableIndex]), 'photo-right');
  assert.equal(resolveSocialDesign(reopened.state().config, reopened.state().config.channels[customizableIndex]).width, 620);
  assert.equal(resolveSocialDesign(reopened.state().config, reopened.state().config.channels[0]).width, defaultSocial.width);
  assert.equal(reopened.state().config.channels.length, defaultSocial.channels.length);
  assert.equal(reopened.state().error, '');
});
