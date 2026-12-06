export interface ConfirmOptions {
  title?: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  variant?: 'danger' | 'warning' | 'primary';
}

export interface AlertOptions {
  title?: string;
  message: string;
  buttonLabel?: string;
}

export interface PromptOptions {
  title?: string;
  message: string;
  defaultValue?: string;
  placeholder?: string;
  confirmLabel?: string;
  cancelLabel?: string;
}

export interface DialogState {
  isOpen: boolean;
  type: 'confirm' | 'alert' | 'prompt';
  title: string;
  message: string;
  defaultValue?: string;
  placeholder?: string;
  confirmLabel: string;
  cancelLabel: string;
  variant: 'danger' | 'warning' | 'primary';
  resolve: (value: any) => void;
}

type DialogListener = (state: DialogState | null) => void;

class DialogService {
  private listener: DialogListener | null = null;

  subscribe(listener: DialogListener) {
    this.listener = listener;
    return () => {
      if (this.listener === listener) {
        this.listener = null;
      }
    };
  }

  confirm(options: ConfirmOptions): Promise<boolean> {
    return new Promise((resolve) => {
      if (!this.listener) {
        // Fallback if not mounted
        resolve(true);
        return;
      }
      this.listener({
        isOpen: true,
        type: 'confirm',
        title: options.title || 'Please Confirm',
        message: options.message,
        confirmLabel: options.confirmLabel || 'Confirm',
        cancelLabel: options.cancelLabel || 'Cancel',
        variant: options.variant || 'primary',
        resolve,
      });
    });
  }

  alert(options: string | AlertOptions): Promise<void> {
    const opts = typeof options === 'string' ? { message: options } : options;
    return new Promise((resolve) => {
      if (!this.listener) {
        resolve();
        return;
      }
      this.listener({
        isOpen: true,
        type: 'alert',
        title: opts.title || 'Attention',
        message: opts.message,
        confirmLabel: opts.buttonLabel || 'OK',
        cancelLabel: '',
        variant: 'primary',
        resolve,
      });
    });
  }

  prompt(options: string | PromptOptions): Promise<string | null> {
    const opts = typeof options === 'string' ? { message: options } : options;
    return new Promise((resolve) => {
      if (!this.listener) {
        if (typeof window !== 'undefined' && window.prompt) {
          resolve(window.prompt(opts.message, opts.defaultValue || ''));
        } else {
          resolve(null);
        }
        return;
      }
      this.listener({
        isOpen: true,
        type: 'prompt',
        title: opts.title || 'Enter Details',
        message: opts.message,
        defaultValue: opts.defaultValue || '',
        placeholder: opts.placeholder || '',
        confirmLabel: opts.confirmLabel || 'Submit',
        cancelLabel: opts.cancelLabel || 'Cancel',
        variant: 'primary',
        resolve,
      });
    });
  }
}

export const dialogService = new DialogService();
