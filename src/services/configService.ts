export interface AppConfigFile {
  optimizeLowSpecMode?: boolean;
}

export const configService = {
  async getConfig(): Promise<AppConfigFile> {
    try {
      const stored = localStorage.getItem('colorcraft_web_config');
      return stored ? JSON.parse(stored) : {};
    } catch {
      return {};
    }
  },

  async setConfig(updates: Partial<AppConfigFile>): Promise<AppConfigFile> {
    const current = await this.getConfig();
    const updated = { ...current, ...updates };

    try {
      localStorage.setItem('colorcraft_web_config', JSON.stringify(updated));
    } catch {}

    if (typeof document !== 'undefined') {
      if (updated.optimizeLowSpecMode) {
        document.documentElement.classList.add('low-spec-mode');
      } else {
        document.documentElement.classList.remove('low-spec-mode');
      }
    }

    return updated;
  },

  init(): void {
    this.getConfig().then((cfg) => {
      if (typeof document !== 'undefined') {
        if (cfg.optimizeLowSpecMode) {
          document.documentElement.classList.add('low-spec-mode');
        } else {
          document.documentElement.classList.remove('low-spec-mode');
        }
      }
    });
  },
};
