import { CSSInjector } from './CSSInjector';
import { EventBus } from './EventBus';
import { createAIOrchestrator } from './ai/createAIOrchestrator';
import type { IAIThemeGenerator } from './ai/types';
import { StorageManager } from './storage/StorageManager';
import type { ThemeEventHandler, ThemeEventType } from './types/events';
import { defaultAIModels } from './types/options';
import type {
  AIOptions,
  CSSOptions,
  GenerateOptions,
  StorageOptions,
  ThemeManagerOptions,
} from './types/options';
import type { Theme, ThemeExportBundle, ThemeInput } from './types/theme';
import { createTheme, isValidTheme } from './types/theme';

/**
 * Main theme manager class.
 * Depends on IAIThemeGenerator (interface) and createAIOrchestrator (factory); provider wiring lives in ai/createAIProvider.
 */
export class ThemeManager {
  private themes: Map<string, Theme> = new Map();
  private activeTheme: Theme | null = null;
  private eventBus: EventBus;
  private cssInjector: CSSInjector;
  private aiOrchestrator: IAIThemeGenerator | null = null;
  private storageManager: StorageManager | null = null;
  private options: ThemeManagerOptions;
  /** Current AI options (updated by configureAI); used so getAIConfig() reflects runtime config */
  private currentAIOptions: AIOptions | null = null;
  private initialized = false;

  constructor(options: ThemeManagerOptions = {}) {
    this.options = options;
    this.eventBus = new EventBus({ debug: options.debug });
    this.cssInjector = new CSSInjector(options.css);

    if (options.ai) {
      this.currentAIOptions = options.ai;
      this.aiOrchestrator = createAIOrchestrator(options.ai);
    }

    // Initialize storage manager if configured
    if (options.storage?.type !== 'none') {
      this.storageManager = new StorageManager(options.storage);
    }

    // Register initial themes
    if (options.themes) {
      this.registerMany(options.themes);
    }
  }

  /**
   * Initialize the theme manager
   */
  async init(): Promise<void> {
    if (this.initialized) return;

    // Load saved theme from storage
    if (this.storageManager && this.options.storage?.autoLoad !== false) {
      const savedThemeId = await this.storageManager.getActiveThemeId();
      const savedThemes = await this.storageManager.getThemes();

      // Register saved themes
      for (const theme of savedThemes) {
        const configured = this.themes.get(theme.id);
        if (!configured) {
          this.themes.set(theme.id, theme);
        } else if (theme.custom !== undefined) {
          // Keep the app's current tokens, including updates to built-in themes.
          this.themes.set(theme.id, { ...configured, custom: theme.custom });
        }
      }

      // Apply saved theme if exists
      const saved = savedThemeId && this.themes.get(savedThemeId);
      if (saved) {
        await this.activate(saved, false);
        this.initialized = true;
        return;
      }
    }

    // Apply default theme
    if (this.options.defaultTheme && this.themes.has(this.options.defaultTheme)) {
      await this.apply(this.options.defaultTheme);
    }

    this.initialized = true;
  }

  /**
   * Register a theme
   */
  register(theme: Theme | ThemeInput): void {
    const normalizedTheme = 'meta' in theme ? theme : createTheme(theme);
    this.themes.set(normalizedTheme.id, normalizedTheme);

    this.eventBus.emit('theme:registered', { theme: normalizedTheme });
  }

  /**
   * Register multiple themes
   */
  registerMany(themes: (Theme | ThemeInput)[]): void {
    for (const theme of themes) {
      this.register(theme);
    }
  }

  /**
   * Unregister a theme
   */
  unregister(themeId: string): boolean {
    if (!this.themes.delete(themeId)) return false;
    if (this.activeTheme?.id === themeId) {
      this.activeTheme = null;
      this.cssInjector.clear();
    }
    if (this.autoStorage) {
      this.autoStorage.removeTheme(themeId).catch(this.reportStorageError);
    }
    this.eventBus.emit('theme:unregistered', { themeId });
    return true;
  }

  private get autoStorage(): StorageManager | null {
    return this.options.storage?.autoSave === false ? null : this.storageManager;
  }

  private reportStorageError = (error: unknown): void => {
    this.eventBus.emit('theme:error', {
      error: error instanceof Error ? error : new Error(String(error)),
      context: 'storage',
    });
  };

  /**
   * Replace the registered theme without switching themes or re-injecting CSS.
   */
  updateThemeCustom(themeId: string, custom: Record<string, unknown>): void {
    const theme = this.themes.get(themeId);
    if (!theme) {
      throw new Error(`Theme not found: ${themeId}`);
    }
    const updated = { ...theme, custom };
    if (this.activeTheme?.id === themeId) {
      this.activeTheme = updated;
    }
    if (this.autoStorage) {
      this.autoStorage.saveTheme(updated).catch(this.reportStorageError);
    }
    this.register(updated);
  }

  /**
   * Apply a theme by ID
   */
  async apply(themeId: string): Promise<void> {
    const theme = this.themes.get(themeId);
    if (!theme) {
      throw new Error(`Theme not found: ${themeId}`);
    }
    await this.activate(theme, true);
  }

  private async activate(theme: Theme, save: boolean): Promise<void> {
    const { id } = theme;
    if (!isValidTheme(theme)) throw new Error(`Invalid theme: ${id}`);
    const previousTheme = this.activeTheme;
    this.cssInjector.inject(theme.tokens);
    this.activeTheme = theme;

    const storage = this.autoStorage;
    if (save && storage) {
      try {
        if (theme.meta.source !== 'builtin') await storage.saveTheme(theme);
        if (this.activeTheme === theme) await storage.setActiveThemeId(id);
      } catch (error) {
        // A failed write must not leave bindings out of sync with the applied CSS.
        this.reportStorageError(error);
      }
    }

    if (this.activeTheme === theme) {
      this.eventBus.emit('theme:changed', { theme, previousTheme });
    }
  }

  /**
   * Generate a theme using AI
   */
  async generate(prompt: string, options: GenerateOptions = {}): Promise<Theme> {
    if (!this.aiOrchestrator) {
      throw new Error(
        'AI is not configured. Please provide AI options when creating ThemeManager.'
      );
    }

    this.eventBus.emit('theme:generating', { prompt });

    const startTime = Date.now();

    try {
      const result = options.baseTheme
        ? await this.aiOrchestrator.adjustTheme(options.baseTheme, prompt, options.customSchema)
        : await this.aiOrchestrator.generateTheme(prompt, options.customSchema);

      const theme: Theme = {
        id: `ai-${Date.now()}`,
        name: prompt.slice(0, 50),
        description: `AI generated theme from: "${prompt}"`,
        tokens: result.tokens,
        custom: result.custom ?? {},
        meta: {
          version: '1.0.0',
          createdAt: Date.now(),
          source: 'ai',
          aiPrompt: prompt,
        },
      };

      if (!isValidTheme(theme)) throw new Error('Invalid generated theme');
      this.register(theme);

      const save = options.autoSave !== false;
      if (options.autoApply !== false) {
        await this.activate(theme, save);
      } else if (save && this.autoStorage) {
        await this.autoStorage.saveTheme(theme);
      }

      const duration = Date.now() - startTime;
      this.eventBus.emit('theme:generated', { theme, prompt, duration });

      return theme;
    } catch (error) {
      this.eventBus.emit('theme:error', {
        error: error instanceof Error ? error : new Error(String(error)),
        context: 'generate',
      });
      throw error;
    }
  }

  /**
   * Get the currently active theme
   */
  getActive(): Theme | null {
    return this.activeTheme;
  }

  /**
   * Get a theme by ID
   */
  get(themeId: string): Theme | undefined {
    return this.themes.get(themeId);
  }

  /**
   * Get all registered themes
   */
  getAll(): Theme[] {
    return Array.from(this.themes.values());
  }

  /**
   * Check if a theme is registered
   */
  has(themeId: string): boolean {
    return this.themes.has(themeId);
  }

  /**
   * Subscribe to an event
   */
  on<T extends ThemeEventType>(event: T, handler: ThemeEventHandler<T>): () => void {
    return this.eventBus.on(event, handler);
  }

  /**
   * Unsubscribe from an event
   */
  off<T extends ThemeEventType>(event: T, handler: ThemeEventHandler<T>): void {
    this.eventBus.off(event, handler);
  }

  /**
   * Get the CSS injector instance
   */
  getCSSInjector(): CSSInjector {
    return this.cssInjector;
  }

  /**
   * Returns the AI generator instance, or null if AI is not configured.
   */
  getAIOrchestrator(): IAIThemeGenerator | null {
    return this.aiOrchestrator;
  }

  /**
   * Get AI configuration info (provider and model) for display
   */
  getAIConfig(): { provider: string; model?: string } | null {
    const ai = this.currentAIOptions ?? this.options.ai;
    if (!ai || !this.aiOrchestrator) return null;

    const provider = typeof ai.provider === 'string' ? ai.provider : ai.provider.name;
    const defaultModel =
      typeof ai.provider === 'string' && ai.provider !== 'custom' && ai.provider !== 'extension'
        ? defaultAIModels[ai.provider]
        : undefined;
    const model = ai.provider === 'extension' ? undefined : ai.model ?? defaultModel;
    return { provider, model };
  }

  /**
   * Get the storage manager instance
   */
  getStorageManager(): StorageManager | null {
    return this.storageManager;
  }

  /**
   * Configure AI options
   */
  configureAI(options: AIOptions): void {
    this.currentAIOptions = options;
    this.aiOrchestrator = createAIOrchestrator(options);
  }

  /**
   * Configure storage options
   */
  configureStorage(options: StorageOptions): void {
    this.options = { ...this.options, storage: options };
    this.storageManager = new StorageManager(options);
  }

  /**
   * Configure CSS options
   */
  configureCSS(options: CSSOptions): void {
    this.cssInjector = new CSSInjector(options);
    // Re-apply active theme if exists
    if (this.activeTheme) {
      this.cssInjector.inject(this.activeTheme.tokens);
    }
  }

  /**
   * Generate CSS variable declarations for the given theme without touching the DOM.
   * Useful for server-side rendering: call this on the server and inject the result
   * into a <style id="themed-js-styles"> tag so the client CSSInjector can find and
   * update it without creating a duplicate or causing a flash of unstyled content.
   */
  getSSRStyles(themeId?: string): string {
    const id = themeId ?? this.options.defaultTheme;
    const theme = id ? this.themes.get(id) : null;
    if (!theme) return '';
    return this.cssInjector.toCSSString(theme.tokens);
  }

  /**
   * Export a single theme as a JSON string.
   */
  exportTheme(themeId: string): string {
    const theme = this.themes.get(themeId);
    if (!theme) throw new Error(`Theme "${themeId}" not found`);
    return JSON.stringify(theme, null, 2);
  }

  /**
   * Export multiple themes as a JSON string.
   * If no IDs are provided, all registered themes are exported.
   */
  exportThemes(themeIds?: string[]): string {
    const ids = themeIds ?? Array.from(this.themes.keys());
    const themes = ids.map((id) => {
      const t = this.themes.get(id);
      if (!t) throw new Error(`Theme "${id}" not found`);
      return t;
    });
    const bundle: ThemeExportBundle = { version: '1', exportedAt: Date.now(), themes };
    return JSON.stringify(bundle, null, 2);
  }

  /**
   * Import and register a single theme from a JSON string.
   * Overwrites any existing theme with the same id.
   */
  importTheme(json: string): Theme {
    let parsed: unknown;
    try {
      parsed = JSON.parse(json);
    } catch {
      throw new Error('importTheme: invalid JSON');
    }
    if (!isValidTheme(parsed)) throw new Error('importTheme: not a valid Theme object');
    this.register(parsed);
    return parsed;
  }

  /**
   * Import and register multiple themes from a JSON string produced by exportThemes().
   * Also accepts a plain JSON array of Theme objects.
   */
  importThemes(json: string): Theme[] {
    let parsed: unknown;
    try {
      parsed = JSON.parse(json);
    } catch {
      throw new Error('importThemes: invalid JSON');
    }

    let raw: unknown[];
    if (Array.isArray(parsed)) {
      raw = parsed;
    } else if (
      typeof parsed === 'object' &&
      parsed !== null &&
      Array.isArray((parsed as Record<string, unknown>).themes)
    ) {
      raw = (parsed as Record<string, unknown>).themes as unknown[];
    } else {
      throw new Error('importThemes: expected an array or an exportThemes() bundle');
    }

    const themes = raw.map((item, i) => {
      if (!isValidTheme(item))
        throw new Error(`importThemes: item at index ${i} is not a valid Theme`);
      return item;
    });
    this.registerMany(themes);
    return themes;
  }

  /**
   * Destroy the theme manager and clean up
   */
  destroy(): void {
    this.cssInjector.clear();
    this.eventBus.clear();
    this.themes.clear();
    this.activeTheme = null;
    this.aiOrchestrator = null;
    this.storageManager = null;
    this.currentAIOptions = null;
    this.initialized = false;
  }
}
