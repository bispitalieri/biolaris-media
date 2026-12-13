import i18n from '../i18n';
import {DEFAULT_ACCENT_COLOR, isHexColor, type AppSettings, type ThemePreference} from './model';

function getAccentColors(hexColor: string) {
  const channels = hexColor.slice(1).match(/.{2}/g)?.map((channel) => Number.parseInt(channel, 16)) ?? [10, 132, 255];
  const [red, green, blue] = channels;
  const toLinear = (channel: number) => {
    const normalized = channel / 255;
    return normalized <= 0.04045 ? normalized / 12.92 : ((normalized + 0.055) / 1.055) ** 2.4;
  };
  const luminance = 0.2126 * toLinear(red) + 0.7152 * toLinear(green) + 0.0722 * toLinear(blue);
  const whiteContrast = 1.05 / (luminance + 0.05);
  const darkContrast = (luminance + 0.05) / 0.05;
  let lowScale = 0;
  let highScale = 1;
  for (let iteration = 0; iteration < 16; iteration += 1) {
    const scale = (lowScale + highScale) / 2;
    const scaledLuminance = 0.2126 * toLinear(red * scale)
      + 0.7152 * toLinear(green * scale)
      + 0.0722 * toLinear(blue * scale);
    if (scaledLuminance <= 0.17) lowScale = scale;
    else highScale = scale;
  }
  const linkColor = luminance <= 0.18
    ? hexColor
    : `#${[red, green, blue].map((channel) => Math.round(channel * lowScale).toString(16).padStart(2, '0')).join('')}`;
  const hover = channels.map((channel) => Math.round(
    luminance < 0.18 ? channel + (255 - channel) * 0.12 : channel * 0.88,
  ));

  return {
    rgb: `${red}, ${green}, ${blue}`,
    hover: `#${hover.map((channel) => channel.toString(16).padStart(2, '0')).join('')}`,
    text: whiteContrast >= darkContrast ? '#ffffff' : '#111113',
    link: linkColor,
  };
}

function resolveTheme(theme: ThemePreference): 'light' | 'dark' {
  if (theme !== 'system') return theme;
  return window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

export function applyAppSettings(settings: AppSettings) {
  document.documentElement.dataset.theme = resolveTheme(settings.general.theme);
  const root = document.documentElement;
  const accentColor = isHexColor(settings.general.accentColor) ? settings.general.accentColor.toLowerCase() : DEFAULT_ACCENT_COLOR;
  const accent = getAccentColors(accentColor);
  root.style.setProperty('--accent-color', accentColor);
  root.style.setProperty('--accent-hover', accent.hover);
  root.style.setProperty('--accent-text', accent.text);
  root.style.setProperty('--accent-link', accent.link);
  root.style.setProperty('--accent-rgb', accent.rgb);
  root.style.setProperty('--accent-soft', `rgba(${accent.rgb}, 0.14)`);
  if (i18n.resolvedLanguage !== settings.general.language) {
    void i18n.changeLanguage(settings.general.language);
  }
}