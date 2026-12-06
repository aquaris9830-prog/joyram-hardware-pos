export interface UndoAction {
  id: string;
  type: string;
  description: string;
  timestamp: number;
  undo: () => void | Promise<void>;
}

type UndoListener = () => void;

class UndoService {
  private stack: UndoAction[] = [];
  private listeners: UndoListener[] = [];

  push(action: Omit<UndoAction, 'id' | 'timestamp'>): UndoAction {
    const item: UndoAction = {
      ...action,
      id: 'undo_' + Date.now() + '_' + Math.random().toString(36).substring(2, 6),
      timestamp: Date.now(),
    };
    this.stack.push(item);
    if (this.stack.length > 50) {
      this.stack.shift();
    }
    this.notify();
    return item;
  }

  canUndo(): boolean {
    return this.stack.length > 0;
  }

  getLastAction(): UndoAction | null {
    return this.stack.length > 0 ? this.stack[this.stack.length - 1] : null;
  }

  async undo(): Promise<string | null> {
    const action = this.stack.pop();
    if (!action) return null;
    this.notify();
    try {
      await action.undo();
      return action.description;
    } catch (err) {
      console.error('Error executing undo:', err);
      throw err;
    }
  }

  clear() {
    this.stack = [];
    this.notify();
  }

  subscribe(listener: UndoListener) {
    this.listeners.push(listener);
    return () => {
      this.listeners = this.listeners.filter((l) => l !== listener);
    };
  }

  private notify() {
    this.listeners.forEach((l) => l());
  }
}

export const undoService = new UndoService();
