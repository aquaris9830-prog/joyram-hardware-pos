import { useState, useEffect } from 'react';

const STORAGE_KEY = 'colorcraft_pos_privacy_masked';

type Listener = (masked: boolean) => void;

class PrivacyService {
  private masked: boolean = false;
  private listeners: Set<Listener> = new Set();

  constructor() {
    if (typeof window !== 'undefined') {
      try {
        const saved = localStorage.getItem(STORAGE_KEY);
        this.masked = saved === 'true';
      } catch (e) {
        this.masked = false;
      }
    }
  }

  public isMasked(): boolean {
    return this.masked;
  }

  public setMasked(value: boolean): void {
    this.masked = value;
    if (typeof window !== 'undefined') {
      try {
        localStorage.setItem(STORAGE_KEY, value ? 'true' : 'false');
      } catch (e) {}
    }
    this.notify();
  }

  public toggle(): boolean {
    this.setMasked(!this.masked);
    return this.masked;
  }

  public subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private notify(): void {
    this.listeners.forEach((l) => {
      try {
        l(this.masked);
      } catch (e) {
        console.error('Error in privacy listener', e);
      }
    });
  }

  public mask(amountOrText: string | number, prefix: string = '₹ '): string {
    if (!this.masked) {
      if (typeof amountOrText === 'number') {
        return prefix + amountOrText.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
      }
      return String(amountOrText);
    }
    return prefix + '••••••';
  }
}

export const privacyService = new PrivacyService();

export function usePrivacy() {
  const [isMasked, setIsMasked] = useState<boolean>(privacyService.isMasked());

  useEffect(() => {
    return privacyService.subscribe((val) => setIsMasked(val));
  }, []);

  const togglePrivacy = () => privacyService.toggle();

  const formatSecret = (value: string | number, prefix: string = '₹ '): string => {
    if (isMasked) return prefix + '••••••';
    if (typeof value === 'number') {
      return prefix + value.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    }
    return String(value);
  };

  return { isMasked, togglePrivacy, formatSecret };
}
