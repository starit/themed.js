export const palette = ['textPrimary', 'primary', 'secondary', 'accent', 'surface'] as const;

export function randomThemeId(themes: { id: string }[], current?: string) {
  const choices = themes.filter(({ id }) => id !== current);
  return choices[Math.floor(Math.random() * choices.length)]?.id;
}
