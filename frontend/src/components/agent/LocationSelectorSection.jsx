import React from 'react';
import { AlertCircle, Plus, Search, X } from 'lucide-react';

export default function LocationSelectorSection({
  metaOptions,
  targetCountries,
  newLocationInput,
  setNewLocationInput,
  onAddLocation,
  onRemoveLocation,
  onSelectLocationOption,
  error,
  onClearError,
}) {
  const suggestions = (metaOptions?.locations || [])
    .filter((loc) => {
      const matchSearch = newLocationInput.trim()
        ? loc.toLowerCase().includes(newLocationInput.toLowerCase().trim())
        : true;
      const notAdded = !(targetCountries || []).some((l) => l.toLowerCase() === loc.toLowerCase());
      return matchSearch && notAdded;
    })
    .slice(0, newLocationInput.trim() ? 15 : 8);

  return (
    <div className="space-y-2.5 text-xs pt-2 border-t border-slate-100">
      <div className="flex items-center justify-between">
        <label className="font-bold text-slate-800">
          Target Search Locations ({(targetCountries || []).length})
        </label>
        <span className="text-slate-400 text-[11px]">Type below to filter locations</span>
      </div>

      <div
        className={`flex flex-wrap gap-1.5 min-h-[42px] p-2.5 rounded-xl border transition-all ${
          error ? 'border-rose-400 bg-rose-50/20 shadow-xs' : 'border-slate-200 bg-slate-50'
        }`}
      >
        {(targetCountries || []).length > 0 ? (
          (targetCountries || []).map((loc) => (
            <span
              key={loc}
              className="bg-emerald-50 border border-emerald-200 text-emerald-900 font-semibold px-2.5 py-1 rounded-lg text-xs flex items-center gap-1.5 shadow-2xs"
            >
              <span>{loc}</span>
              <button
                type="button"
                onClick={() => onRemoveLocation(loc)}
                className="text-emerald-500 hover:text-rose-600 cursor-pointer"
                title={`Remove ${loc}`}
              >
                <X className="w-3 h-3" />
              </button>
            </span>
          ))
        ) : (
          <span className="text-[11px] text-slate-400 italic py-0.5 px-1">
            No locations selected yet. Click a quick chip below or type a city/country.
          </span>
        )}
      </div>

      {error && (
        <p className="text-[11px] font-semibold text-rose-600 flex items-center gap-1.5">
          <AlertCircle className="w-3.5 h-3.5 shrink-0" />
          <span>{error}</span>
        </p>
      )}

      <form onSubmit={onAddLocation} className="flex gap-2">
        <div className="relative flex-1">
          <input
            type="text"
            value={newLocationInput}
            onChange={(e) => {
              setNewLocationInput(e.target.value);
              if (error) onClearError();
            }}
            placeholder="Type keyword to filter locations (e.g. Kerala, Kochi, Bangalore, Remote)..."
            className="w-full pl-8 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-900 focus:outline-none focus:ring-1 focus:ring-emerald-500 focus:bg-white"
          />
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
        </div>
        <button
          type="submit"
          className="px-4 py-2 bg-slate-800 hover:bg-slate-900 text-white font-semibold rounded-lg text-xs flex items-center gap-1 cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Add</span>
        </button>
      </form>

      <div className="pt-1 space-y-1.5">
        <span className="text-[11px] text-slate-500 font-semibold block">
          {newLocationInput.trim()
            ? `Matching Locations for "${newLocationInput}":`
            : 'Popular IT & Regional Locations (Click to add):'}
        </span>
        <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto p-1">
          {suggestions.map((loc) => (
            <button
              key={loc}
              type="button"
              onClick={() => onSelectLocationOption(loc)}
              className="px-2.5 py-1 bg-slate-100 hover:bg-emerald-50 hover:text-emerald-800 hover:border-emerald-300 text-slate-700 text-[11px] font-medium rounded-lg border border-slate-200 transition-all cursor-pointer flex items-center gap-1"
            >
              <Plus className="w-3 h-3 text-slate-400" />
              <span>{loc}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
