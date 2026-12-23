import { useTheme } from '@themed.js/react';
import { type ReactNode, useState } from 'react';
import { palette, randomThemeId } from '../../shared/palettes';

interface PlaygroundProps {
  framework: 'React' | 'Next.js';
  generator: ReactNode;
  children: ReactNode;
}

export function Playground({ framework, generator, children }: PlaygroundProps) {
  const { themes, theme, apply } = useTheme();
  const [showGenerator, setShowGenerator] = useState(false);

  function shuffle() {
    const id = randomThemeId(themes, theme?.id);
    if (id) apply(id);
  }

  return (
    <main className="container" data-theme={theme?.id}>
      <header className="masthead">
        <div className="brand">
          themed.js <span>{framework}</span>
        </div>
        <nav>
          <a href="https://github.com/starit/themed.js#readme">Docs ↗</a>
          <a href="https://github.com/starit/themed.js">GitHub</a>
        </nav>
      </header>
      <section className="hero">
        <h1>
          Theme <em>playground</em>
        </h1>
        <p>Switch themes, explore design tokens, or create your own palette with AI.</p>
        <div className="hero-actions">
          <button
            type="button"
            className="generate-toggle"
            aria-expanded={showGenerator}
            aria-controls="generator"
            onClick={() => setShowGenerator(!showGenerator)}
          >
            Generate with AI
          </button>
          <button type="button" className="shuffle" onClick={shuffle}>
            Shuffle
          </button>
        </div>
      </section>
      <section className="generator" id="generator" hidden={!showGenerator}>
        {generator}
      </section>
      <h2 className="section-title">Themes</h2>
      <div className="theme-selector">
        {themes.map((t) => (
          <button
            type="button"
            key={t.id}
            className="theme-btn"
            aria-pressed={t.id === theme?.id}
            onClick={() => apply(t.id)}
          >
            <span className="palette" aria-hidden="true">
              {palette.map((token) => (
                <i key={token} style={{ backgroundColor: t.tokens.colors[token] }} />
              ))}
            </span>
            <span className="theme-label">{t.name}</span>
          </button>
        ))}
      </div>
      {children}
    </main>
  );
}
