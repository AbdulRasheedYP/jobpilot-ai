import React from 'react';
import { AlertCircle, Plus, Search, X } from 'lucide-react';

export default function RoleSelectorSection({
  metaOptions,
  targetRoles,
  newRoleInput,
  setNewRoleInput,
  selectedCategory,
  setSelectedCategory,
  onAddRole,
  onRemoveRole,
  onSelectRoleOption,
  error,
  onClearError,
}) {
  const pool =
    selectedCategory !== 'All' && metaOptions?.role_categories?.[selectedCategory]
      ? metaOptions.role_categories[selectedCategory]
      : metaOptions?.roles || [];
  const search = newRoleInput.trim().toLowerCase();
  const filtered = pool.filter((r) => {
    const matchSearch = search ? r.toLowerCase().includes(search) : true;
    const notAdded = !(targetRoles || []).some((tr) => tr.toLowerCase() === r.toLowerCase());
    return matchSearch && notAdded;
  });
  const displayList = filtered.slice(0, search ? 30 : selectedCategory !== 'All' ? 40 : 16);

  return (
    <div className="space-y-2.5 text-xs">
      <div className="flex items-center justify-between">
        <label className="font-bold text-slate-800">Target Roles ({(targetRoles || []).length})</label>
        <span className="text-slate-400 text-[11px]">Type below to filter roles</span>
      </div>

      <div
        className={`flex flex-wrap gap-1.5 min-h-[42px] p-2.5 rounded-xl border transition-all ${
          error ? 'border-rose-400 bg-rose-50/20 shadow-xs' : 'border-slate-200 bg-slate-50'
        }`}
      >
        {(targetRoles || []).length > 0 ? (
          (targetRoles || []).map((role) => (
            <span
              key={role}
              className="bg-emerald-50 border border-emerald-200 text-emerald-900 font-semibold px-2.5 py-1 rounded-lg text-xs flex items-center gap-1.5 shadow-2xs"
            >
              <span>{role}</span>
              <button
                type="button"
                onClick={() => onRemoveRole(role)}
                className="text-emerald-500 hover:text-rose-600 cursor-pointer"
                title={`Remove ${role}`}
              >
                <X className="w-3 h-3" />
              </button>
            </span>
          ))
        ) : (
          <span className="text-[11px] text-slate-400 italic py-0.5 px-1">
            No target roles selected yet. Pick from categories below or type any role.
          </span>
        )}
      </div>

      {error && (
        <p className="text-[11px] font-semibold text-rose-600 flex items-center gap-1.5">
          <AlertCircle className="w-3.5 h-3.5 shrink-0" />
          <span>{error}</span>
        </p>
      )}

      <form onSubmit={onAddRole} className="flex gap-2">
        <div className="relative flex-1">
          <input
            type="text"
            value={newRoleInput}
            onChange={(e) => {
              setNewRoleInput(e.target.value);
              if (error) onClearError();
            }}
            placeholder="Search across 400+ roles or type custom role (e.g. Data Analyst, RPA, Python, Finance)..."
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

      <div className="flex items-center gap-1.5 flex-wrap pt-0.5">
        <span className="text-[10px] text-slate-500 font-semibold">Level Prefixes:</span>
        {['Fresher', 'Junior', 'Associate', 'Executive', 'Senior', 'Lead', 'Manager', 'Intern'].map((lvl) => (
          <button
            key={lvl}
            type="button"
            onClick={() => {
              const curr = newRoleInput.trim();
              if (!curr) {
                setNewRoleInput(`${lvl} `);
              } else if (!curr.toLowerCase().startsWith(lvl.toLowerCase())) {
                setNewRoleInput(`${lvl} ${curr}`);
              }
            }}
            className="px-2 py-0.5 bg-slate-100 hover:bg-emerald-50 hover:text-emerald-800 hover:border-emerald-300 text-slate-600 text-[10px] font-medium rounded border border-slate-200 transition-colors cursor-pointer"
          >
            + {lvl}
          </button>
        ))}
      </div>

      <div className="space-y-1.5 pt-1">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-semibold text-slate-600">
            Browse Roles by Industry ({Object.keys(metaOptions?.role_categories || {}).length || 18} Categories):
          </span>
          {selectedCategory !== 'All' && (
            <button
              type="button"
              onClick={() => setSelectedCategory('All')}
              className="text-[10px] text-emerald-600 hover:text-emerald-700 font-semibold cursor-pointer"
            >
              Clear Filter (Show All)
            </button>
          )}
        </div>
        <div className="flex gap-1.5 overflow-x-auto pb-1.5 scroll-smooth">
          <button
            type="button"
            onClick={() => setSelectedCategory('All')}
            className={`px-2.5 py-1 text-[11px] font-medium rounded-full shrink-0 transition-all cursor-pointer ${
              selectedCategory === 'All'
                ? 'bg-slate-900 text-white font-semibold shadow-xs'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
          >
            All Categories
          </button>
          {Object.keys(metaOptions?.role_categories || {}).map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setSelectedCategory(cat)}
              className={`px-2.5 py-1 text-[11px] font-medium rounded-full shrink-0 transition-all cursor-pointer ${
                selectedCategory === cat
                  ? 'bg-emerald-600 text-white font-semibold shadow-xs'
                  : 'bg-slate-100 text-slate-600 hover:bg-emerald-50 hover:text-emerald-700'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      <div className="pt-1 space-y-1.5">
        <span className="text-[11px] text-slate-500 font-semibold block">
          {newRoleInput.trim()
            ? `Matching Roles for "${newRoleInput}":`
            : selectedCategory !== 'All'
            ? `${selectedCategory} Roles (Click to add):`
            : 'Popular Roles (Click to add or select a category above):'}
        </span>
        <div className="flex flex-wrap gap-1.5 max-h-36 overflow-y-auto p-1 border border-slate-100 rounded-lg bg-slate-50/50">
          {displayList.length === 0 ? (
            <span className="text-[11px] text-slate-400 py-1 px-2 italic">
              No matching unselected roles found. Type in the box above to add a custom role.
            </span>
          ) : (
            displayList.map((role) => (
              <button
                key={role}
                type="button"
                onClick={() => onSelectRoleOption(role)}
                className="px-2.5 py-1 bg-white hover:bg-emerald-50 hover:text-emerald-800 hover:border-emerald-300 text-slate-700 text-[11px] font-medium rounded-lg border border-slate-200 transition-all cursor-pointer flex items-center gap-1 shadow-2xs"
              >
                <Plus className="w-3 h-3 text-emerald-500" />
                <span>{role}</span>
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
