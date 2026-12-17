import type { Theme } from '../types/theme';
import type {
  ColorTokens,
  RadiusTokens,
  ShadowTokens,
  ThemeTokens,
  TypographyTokens,
} from '../types/tokens';
import {
  defaultColorTokens,
  defaultRadiusTokens,
  defaultShadowTokens,
  defaultSpacingTokens,
  defaultTransitionTokens,
  defaultTypographyTokens,
} from '../types/tokens';
import { hslToRgb, mix, rgbToHex } from '../utils/color';
import { meetsContrastRequirement } from '../utils/contrast';
import type { Message } from './providers/base';
import type { AIGenerateResult } from './types';

/**
 * System prompt for theme generation
 */
const SYSTEM_PROMPT = `You are a professional UI/UX designer and color theory expert. Your task is to generate beautiful, harmonious color themes for web applications.

When generating a theme, you MUST respond with ONLY a valid JSON object containing the theme tokens. No explanations, no markdown code blocks, just pure JSON.

The JSON must follow this exact structure:
{
  "colors": {
    "primary": "#hex",      // Main brand color
    "secondary": "#hex",    // Secondary brand color
    "accent": "#hex",       // Accent color for highlights
    "background": "#hex",   // Page background
    "surface": "#hex",      // Card/component background
    "error": "#hex",        // Error state color
    "warning": "#hex",      // Warning state color
    "success": "#hex",      // Success state color
    "info": "#hex",         // Info state color
    "textPrimary": "#hex",  // Main text color
    "textSecondary": "#hex",// Secondary text color
    "textDisabled": "#hex", // Disabled text color
    "textInverse": "#hex",  // Button text on primary
    "border": "#hex",       // Default border color
    "borderLight": "#hex",  // Light border color
    "borderDark": "#hex"    // Dark border color
  },
  "typography": {
    "fontFamily": {
      "sans": "font-family string",
      "serif": "font-family string",
      "mono": "font-family string"
    },
    "fontSize": {
      "xs": "0.75rem",
      "sm": "0.875rem",
      "base": "1rem",
      "lg": "1.125rem",
      "xl": "1.25rem",
      "2xl": "1.5rem",
      "3xl": "1.875rem"
    },
    "fontWeight": {
      "light": 300,
      "normal": 400,
      "medium": 500,
      "semibold": 600,
      "bold": 700
    },
    "lineHeight": {
      "tight": 1.25,
      "normal": 1.5,
      "relaxed": 1.75
    }
  },
  "radius": {
    "none": "0",
    "sm": "0.25rem",
    "md": "0.5rem",
    "lg": "0.75rem",
    "full": "9999px"
  },
  "shadow": {
    "none": "none",
    "sm": "0 1px 2px 0 rgb(0 0 0 / 0.05)",
    "md": "0 4px 6px -1px rgb(0 0 0 / 0.1), 0 2px 4px -2px rgb(0 0 0 / 0.1)",
    "lg": "0 10px 15px -3px rgb(0 0 0 / 0.1), 0 4px 6px -4px rgb(0 0 0 / 0.1)"
  }
}

You MAY omit "radius" and "shadow"; if omitted, defaults will be used. When included:
- radius: use CSS length (e.g. "0.25rem", "0.5rem") or "9999px" for full; affects rounded vs sharp feel.
- shadow: use "none" or a valid CSS box-shadow string; affects flat vs elevated feel.

Guidelines for color generation:
1. Use opaque hex colors. Ensure at least 4.5:1 contrast for textPrimary and textSecondary on both background and surface, and textInverse on primary.
2. Create a cohesive palette with harmonious colors
3. Consider the mood and tone requested by the user
4. Use appropriate colors for semantic states (error=red tones, success=green tones, etc.)
5. Text colors should be readable on their intended backgrounds`;

/**
 * Prompt engine for building AI prompts
 */
export class PromptEngine {
  private systemPrompt: string;

  constructor(customSystemPrompt?: string) {
    this.systemPrompt = customSystemPrompt ?? SYSTEM_PROMPT;
  }

  /**
   * Extra instruction appended to system prompt when a custom schema is requested.
   */
  private static readonly CUSTOM_SCHEMA_SYSTEM_ADDENDUM = `

Additionally, if the user provides a "Custom structure" description, you MUST include a top-level "custom" field in your JSON response containing the generated data. The "custom" field must be a plain JSON object (not an array). If the input looks like a JSON skeleton (starts with "{"), treat it as a structure template and fill in appropriate values that match the theme; otherwise treat it as a natural language description and generate a suitable JSON structure.`;

  /**
   * Build messages for generating a new theme
   */
  buildGeneratePrompt(userPrompt: string, customSchema?: string): Message[] {
    const systemContent = customSchema
      ? this.systemPrompt + PromptEngine.CUSTOM_SCHEMA_SYSTEM_ADDENDUM
      : this.systemPrompt;

    const customPart = customSchema
      ? `\n\nCustom structure: ${customSchema}\n\nRespond with ONLY the JSON, including a top-level "custom" field alongside "colors", "typography", etc.`
      : '\n\nRemember: Respond with ONLY the JSON object, no other text or formatting.';

    return [
      { role: 'system', content: systemContent },
      {
        role: 'user',
        content: `Generate a theme based on this description: "${userPrompt}"${customPart}`,
      },
    ];
  }

  /**
   * Build messages for adjusting an existing theme
   */
  buildAdjustPrompt(theme: Theme, instruction: string, customSchema?: string): Message[] {
    const systemContent = customSchema
      ? this.systemPrompt + PromptEngine.CUSTOM_SCHEMA_SYSTEM_ADDENDUM
      : this.systemPrompt;

    const customPart = customSchema
      ? `\n\nCustom structure: ${customSchema}\n\nRespond with ONLY the complete JSON object (including colors, typography, and optionally radius and shadow), plus a top-level "custom" field.`
      : '\n\nRemember: Respond with ONLY the complete JSON object (including colors, typography, and optionally radius and shadow), no other text or formatting.';

    return [
      { role: 'system', content: systemContent },
      {
        role: 'user',
        content: `Here is the current theme:\n\n${JSON.stringify(theme.tokens, null, 2)}\n\nPlease modify this theme according to the following instruction: "${instruction}"${customPart}`,
      },
    ];
  }

  /**
   * Parse AI response into tokens + optional custom data.
   * The "custom" top-level field (if present and a plain object) is extracted before token normalisation.
   */
  parseFullResponse(response: string): AIGenerateResult {
    let jsonStr = response.trim();

    const codeBlockMatch = jsonStr.match(/```(?:json)?\s*([\s\S]*?)```/);
    if (codeBlockMatch) {
      jsonStr = codeBlockMatch[1].trim();
    }

    const jsonMatch = jsonStr.match(/\{[\s\S]*\}/);
    if (jsonMatch) {
      jsonStr = jsonMatch[0];
    }

    let parsed: unknown;
    try {
      parsed = JSON.parse(jsonStr);
    } catch (error) {
      throw new Error(`Failed to parse AI response as JSON: ${error}`);
    }

    if (typeof parsed !== 'object' || parsed === null) {
      throw new Error('Invalid AI response: expected an object');
    }

    const obj = parsed as Record<string, unknown>;

    // Extract and remove "custom" before passing the rest to normalizeTokens
    let custom: Record<string, unknown> | undefined;
    if (
      obj.custom !== undefined &&
      typeof obj.custom === 'object' &&
      obj.custom !== null &&
      !Array.isArray(obj.custom)
    ) {
      custom = obj.custom as Record<string, unknown>;
    }
    const { custom: _removed, ...rest } = obj;
    void _removed;

    const tokens = this.normalizeTokens(rest);
    return { tokens, ...(custom !== undefined ? { custom } : {}) };
  }

  /**
   * Parse AI response to ThemeTokens (backward-compatible, tokens only).
   */
  parseResponse(response: string): ThemeTokens {
    return this.parseFullResponse(response).tokens;
  }

  /**
   * Normalize and validate parsed tokens
   */
  private normalizeTokens(parsed: unknown): ThemeTokens {
    if (typeof parsed !== 'object' || parsed === null) {
      throw new Error('Invalid theme tokens: expected an object');
    }

    const obj = parsed as Record<string, unknown>;

    // Validate colors
    if (!obj.colors || typeof obj.colors !== 'object' || Array.isArray(obj.colors)) {
      throw new Error('Invalid theme tokens: missing or invalid colors');
    }

    const colors = this.normalizeColors(obj.colors as Record<string, unknown>);

    // Use default typography if not provided or merge with defaults
    let typography: TypographyTokens;
    if (obj.typography && typeof obj.typography === 'object') {
      typography = this.normalizeTypography(obj.typography as Record<string, unknown>);
    } else {
      typography = { ...defaultTypographyTokens };
    }

    // Spacing and transition: always use defaults (structural/consistent)
    const spacing = defaultSpacingTokens;
    const transition = defaultTransitionTokens;

    // Radius and shadow: use AI output when valid, else defaults (option B)
    const radius =
      obj.radius && typeof obj.radius === 'object'
        ? this.normalizeRadius(obj.radius as Record<string, unknown>)
        : defaultRadiusTokens;
    const shadow =
      obj.shadow && typeof obj.shadow === 'object'
        ? this.normalizeShadow(obj.shadow as Record<string, unknown>)
        : defaultShadowTokens;

    return { colors, typography, spacing, radius, shadow, transition };
  }

  /**
   * Normalize radius tokens from AI; invalid keys fall back to default
   */
  private normalizeRadius(radius: Record<string, unknown>): RadiusTokens {
    const keys: (keyof RadiusTokens)[] = ['none', 'sm', 'md', 'lg', 'full'];
    const result: Partial<RadiusTokens> = {};
    for (const key of keys) {
      const value = radius[key];
      result[key] =
        typeof value === 'string' && this.isValidRadiusValue(value)
          ? value
          : defaultRadiusTokens[key];
    }
    return result as RadiusTokens;
  }

  /**
   * Normalize shadow tokens from AI; invalid keys fall back to default
   */
  private normalizeShadow(shadow: Record<string, unknown>): ShadowTokens {
    const keys: (keyof ShadowTokens)[] = ['none', 'sm', 'md', 'lg'];
    const result: Partial<ShadowTokens> = {};
    for (const key of keys) {
      const value = shadow[key];
      result[key] =
        typeof value === 'string' && this.isValidShadowValue(value)
          ? value
          : defaultShadowTokens[key];
    }
    return result as ShadowTokens;
  }

  private isValidRadiusValue(s: string): boolean {
    if (s.length === 0 || s.length > 30) return false;
    if (s === '0' || s === 'none') return true;
    if (s === '9999px') return true;
    return /^\d+(\.\d+)?(rem|px)$/.test(s.trim());
  }

  private isValidShadowValue(s: string): boolean {
    if (s.length === 0 || s.length > 500) return false;
    if (s.trim().toLowerCase() === 'none') return true;
    // Allowlist: digits, letters, whitespace, parens, comma, dot, %, #, -, +, /
    // Covers: px offsets, hex/rgb/rgba colors, inset, modern rgb(r g b / a) syntax
    // Blocks CSS-breaking chars: } { ; < >
    return /^[a-zA-Z0-9\s\(\),\.%#\-\+\/]+$/.test(s.trim());
  }

  /**
   * Normalize color tokens
   */
  private normalizeColors(colors: Record<string, unknown>): ColorTokens {
    const result = { ...defaultColorTokens };
    for (const key of Object.keys(result) as (keyof ColorTokens)[]) {
      const value = colors[key];
      if (typeof value === 'string' && this.isValidColor(value)) {
        result[key] = value;
      }
    }

    // Contrast calculations need opaque colors, not unresolved CSS values.
    for (const key of [
      'background',
      'surface',
      'primary',
      'textPrimary',
      'textSecondary',
      'textInverse',
    ] as const) {
      result[key] = this.opaqueHex(result[key]) ?? defaultColorTokens[key];
    }

    // A light surface on a dark page (or vice versa) may have no common
    // readable foreground. Prefer the requested page color in that case.
    const backgrounds = [result.background, result.surface];
    const canRead = (text: string) => backgrounds.every((bg) => meetsContrastRequirement(text, bg));
    if (
      !canRead('#000') &&
      !canRead('#fff') &&
      (!canRead(result.textPrimary) || !canRead(result.textSecondary))
    ) {
      result.surface = result.background;
      backgrounds.pop();
    }
    result.textPrimary = this.readableText(result.textPrimary, backgrounds);
    result.textSecondary = this.readableText(result.textSecondary, backgrounds);
    result.textInverse = this.readableText(result.textInverse, [result.primary]);
    return result;
  }

  /** Resolve common opaque model responses without depending on a browser CSS parser. */
  private opaqueHex(value: string): string | undefined {
    if (/^#(?:[\da-f]{3}|[\da-f]{6})$/i.test(value)) return value;
    if (/^#[\da-f]{6}ff$/i.test(value)) return value.slice(0, 7);
    if (value.toLowerCase() === 'white') return '#ffffff';
    if (value.toLowerCase() === 'black') return '#000000';
    const match = /^(rgb|hsl)a?\(([^)]+)\)$/.exec(value);
    if (!match) return;
    const parts = match[2].trim().split(/[,\s]+/);
    if (parts.length === 4 && (Number(parts[3]) === 1 || parts[3] === '100%')) parts.pop();
    if (parts.length !== 3 || parts.some((p) => !/^\d+(\.\d+)?%?$/.test(p))) return;
    if (match[1] === 'hsl') {
      const [h, s, l] = parts.map(Number.parseFloat);
      if (parts[0].endsWith('%') || !parts[1].endsWith('%') || !parts[2].endsWith('%')) return;
      return rgbToHex(hslToRgb({ h: h % 360, s: Math.min(s, 100), l: Math.min(l, 100) }));
    }
    const [r, g, b] = parts.map((p) =>
      p.endsWith('%') ? (Number.parseFloat(p) * 255) / 100 : Number(p)
    );
    return rgbToHex({ r, g, b });
  }

  private readableText(text: string, backgrounds: string[]): string {
    const passes = (color: string) =>
      backgrounds.every((bg) => meetsContrastRequirement(color, bg));
    if (passes(text)) return text;
    const target = passes('#000') ? '#000000' : '#ffffff';
    // Preserve the hue as far as possible, with a guaranteed AA endpoint.
    for (let weight = 5; weight < 100; weight += 5) {
      const candidate = mix(text, target, weight);
      if (passes(candidate)) return candidate;
    }
    return target;
  }

  /**
   * Normalize typography tokens
   */
  // Allowlist for font-family values: letters, digits, spaces, hyphens, quotes, commas, dots
  // Blocks CSS-breaking chars: } { ; < > backtick newline
  private isValidFontFamily(s: string): boolean {
    if (typeof s !== 'string' || s.length === 0 || s.length > 200) return false;
    return /^[a-zA-Z0-9\s\-'",\.]+$/.test(s);
  }

  private normalizeTypography(typography: Record<string, unknown>): TypographyTokens {
    const ff = typography.fontFamily as Record<string, string> | undefined;
    const safeFontFamily = (val: string | undefined, fallback: string): string => {
      return typeof val === 'string' && this.isValidFontFamily(val) ? val : fallback;
    };
    return {
      fontFamily: {
        sans: safeFontFamily(ff?.sans, defaultTypographyTokens.fontFamily.sans),
        serif: safeFontFamily(ff?.serif, defaultTypographyTokens.fontFamily.serif),
        mono: safeFontFamily(ff?.mono, defaultTypographyTokens.fontFamily.mono),
      },
      fontSize: {
        xs:
          (typography.fontSize as Record<string, string>)?.xs ??
          defaultTypographyTokens.fontSize.xs,
        sm:
          (typography.fontSize as Record<string, string>)?.sm ??
          defaultTypographyTokens.fontSize.sm,
        base:
          (typography.fontSize as Record<string, string>)?.base ??
          defaultTypographyTokens.fontSize.base,
        lg:
          (typography.fontSize as Record<string, string>)?.lg ??
          defaultTypographyTokens.fontSize.lg,
        xl:
          (typography.fontSize as Record<string, string>)?.xl ??
          defaultTypographyTokens.fontSize.xl,
        '2xl':
          (typography.fontSize as Record<string, string>)?.['2xl'] ??
          defaultTypographyTokens.fontSize['2xl'],
        '3xl':
          (typography.fontSize as Record<string, string>)?.['3xl'] ??
          defaultTypographyTokens.fontSize['3xl'],
      },
      fontWeight: {
        light:
          (typography.fontWeight as Record<string, number>)?.light ??
          defaultTypographyTokens.fontWeight.light,
        normal:
          (typography.fontWeight as Record<string, number>)?.normal ??
          defaultTypographyTokens.fontWeight.normal,
        medium:
          (typography.fontWeight as Record<string, number>)?.medium ??
          defaultTypographyTokens.fontWeight.medium,
        semibold:
          (typography.fontWeight as Record<string, number>)?.semibold ??
          defaultTypographyTokens.fontWeight.semibold,
        bold:
          (typography.fontWeight as Record<string, number>)?.bold ??
          defaultTypographyTokens.fontWeight.bold,
      },
      lineHeight: {
        tight:
          (typography.lineHeight as Record<string, number>)?.tight ??
          defaultTypographyTokens.lineHeight.tight,
        normal:
          (typography.lineHeight as Record<string, number>)?.normal ??
          defaultTypographyTokens.lineHeight.normal,
        relaxed:
          (typography.lineHeight as Record<string, number>)?.relaxed ??
          defaultTypographyTokens.lineHeight.relaxed,
      },
    };
  }

  /**
   * Check if a string is a valid CSS color
   */
  private isValidColor(color: string): boolean {
    // Basic hex color validation
    if (/^#([0-9A-Fa-f]{3}|[0-9A-Fa-f]{6}|[0-9A-Fa-f]{8})$/.test(color)) {
      return true;
    }
    // RGB/RGBA
    if (/^rgba?\([\d\s,%.]+\)$/.test(color)) {
      return true;
    }
    // HSL/HSLA
    if (/^hsla?\([\d\s,%.]+\)$/.test(color)) {
      return true;
    }
    // Named colors (basic check)
    if (/^[a-zA-Z]+$/.test(color) && color.length <= 20) {
      return true;
    }
    return false;
  }
}
