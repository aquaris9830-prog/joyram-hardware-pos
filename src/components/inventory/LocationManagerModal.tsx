import React, { useState } from 'react';
import { X, MapPin, Plus, Edit2, Trash2, Check } from 'lucide-react';
import { Location } from '../../types';
import { dialogService } from '../../services/dialogService';

interface LocationManagerModalProps {
  locations: Location[];
  onAddLocation: (name: string) => void;
  onUpdateLocation?: (id: string, name: string) => void;
  onDeleteLocation?: (id: string) => void;
  onClose: () => void;
}

export const LocationManagerModal: React.FC<LocationManagerModalProps> = ({
  locations,
  onAddLocation,
  onUpdateLocation,
  onDeleteLocation,
  onClose,
}) => {
  const [newLocationName, setNewLocationName] = useState('');
  const [error, setError] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState('');

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newLocationName.trim()) {
      setError('Please enter a location name');
      return;
    }
    const exists = locations.some(
      (l) => l.name.toLowerCase() === newLocationName.trim().toLowerCase()
    );
    if (exists) {
      setError('A location with this name already exists');
      return;
    }

    onAddLocation(newLocationName.trim());
    setNewLocationName('');
    setError('');
  };

  const startEdit = (loc: Location) => {
    setEditingId(loc.id);
    setEditingName(loc.name);
  };

  const saveEdit = (id: string) => {
    if (!editingName.trim()) return;
    if (onUpdateLocation) {
      onUpdateLocation(id, editingName.trim());
    }
    setEditingId(null);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-in fade-in">
      <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-2xl w-full max-w-md overflow-hidden flex flex-col">
        {/* Header */}
        <div className="px-6 py-5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-indigo-50 dark:bg-indigo-950 flex items-center justify-center text-indigo-600 dark:text-indigo-400">
              <MapPin className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-base text-slate-900 dark:text-white">
                Multi-Location Management
              </h3>
              <p className="text-xs text-slate-400">
                Manage stock godowns, shop racks & custom storage branches
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-xl text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content */}
        <div className="p-6 space-y-5">
          {/* Add Form */}
          <form onSubmit={handleAdd} className="space-y-2">
            <label className="text-xs font-semibold text-slate-600 dark:text-slate-400 uppercase tracking-wider block">
              + Add Unlimited Custom Location
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                autoFocus
                value={newLocationName}
                onFocus={(e) => e.target.select()}
                onChange={(e) => {
                  setNewLocationName(e.target.value);
                  setError('');
                }}
                placeholder="e.g. Godown 2, Upper Rack, Warehouse B"
                className="flex-1 px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white text-xs focus:ring-2 focus:ring-indigo-500 font-medium"
              />
              <button
                type="submit"
                className="px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-xs flex items-center gap-1 shadow-sm transition cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Add</span>
              </button>
            </div>
            {error && <p className="text-xs text-rose-500 font-medium">{error}</p>}
          </form>

          {/* Existing Locations List */}
          <div>
            <label className="text-xs font-semibold text-slate-600 dark:text-slate-400 uppercase tracking-wider block mb-2">
              Configured Storage Locations ({locations.length})
            </label>
            <div className="space-y-2 max-h-64 overflow-y-auto pr-1 scrollbar-thin">
              {locations.map((loc) => (
                <div
                  key={loc.id}
                  className="flex items-center justify-between p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/40 text-xs"
                >
                  <div className="flex items-center gap-2 flex-1 mr-2">
                    <MapPin className="w-4 h-4 text-indigo-500 flex-shrink-0" />
                    {editingId === loc.id ? (
                      <div className="flex items-center gap-1.5 flex-1">
                        <input
                          type="text"
                          value={editingName}
                          autoFocus
                          onFocus={(e) => e.target.select()}
                          onChange={(e) => setEditingName(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') saveEdit(loc.id);
                            if (e.key === 'Escape') setEditingId(null);
                          }}
                          className="px-2 py-1 rounded border border-indigo-400 bg-white dark:bg-slate-900 text-xs font-bold w-full"
                        />
                        <button
                          type="button"
                          onClick={() => saveEdit(loc.id)}
                          className="p-1 rounded bg-indigo-600 text-white"
                        >
                          <Check className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ) : (
                      <span className="font-bold text-slate-800 dark:text-slate-200">
                        {loc.name}
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5">
                    {Boolean(loc.is_default) ? (
                      <span className="px-2 py-0.5 rounded-md bg-indigo-100 dark:bg-indigo-950 text-indigo-600 dark:text-indigo-400 text-[10px] font-bold">
                        Default Store
                      </span>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={() => startEdit(loc)}
                          title="Rename location"
                          className="p-1.5 text-slate-400 hover:text-indigo-600 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>
                        {onDeleteLocation && (
                          <button
                            type="button"
                            onClick={async () => {
                              const confirmed = await dialogService.confirm({
                                title: 'Delete Storage Location',
                                message: `Delete storage location "${loc.name}"? Stock stored in this location will be cleared.`,
                                variant: 'danger',
                                confirmLabel: 'Delete Location',
                              });
                              if (confirmed) {
                                onDeleteLocation(loc.id);
                              }
                            }}
                            title="Delete location"
                            className="p-1.5 text-slate-400 hover:text-rose-500 rounded-lg hover:bg-rose-50 dark:hover:bg-rose-950/40 transition cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="p-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900 flex justify-end">
          <button
            onClick={onClose}
            className="px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-xs shadow-md transition cursor-pointer"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
