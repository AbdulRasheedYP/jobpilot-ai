import React from 'react';
import { Briefcase, GraduationCap, Plus, Trash2 } from 'lucide-react';

export function ExperienceSection({
  experience,
  showAddExp,
  setShowAddExp,
  newExp,
  setNewExp,
  handleAddExperience,
  handleRemoveExperience,
}) {
  const list = experience || [];

  return (
    <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-5">
      <div className="flex items-center justify-between border-b border-slate-100 pb-3">
        <div>
          <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
            <Briefcase className="w-5 h-5 text-emerald-600" />
            <span>Work Experience ({list.length})</span>
          </h3>
          <p className="text-xs text-slate-500 mt-1">
            Experience fit contributes 15% to matching scores.
          </p>
        </div>
        <button
          onClick={() => setShowAddExp(!showAddExp)}
          className="text-xs font-semibold text-emerald-600 hover:text-emerald-700 flex items-center gap-1 cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>{showAddExp ? 'Cancel' : 'Add Experience'}</span>
        </button>
      </div>

      {showAddExp && (
        <div className="p-4 bg-slate-50 rounded-xl border border-slate-200 space-y-3 text-xs">
          <h4 className="font-bold text-slate-800">Add New Experience</h4>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input
              type="text"
              placeholder="Company name"
              value={newExp?.company || ''}
              onChange={(e) => setNewExp({ ...(newExp || {}), company: e.target.value })}
              className="px-3 py-1.5 bg-white border border-slate-200 rounded-lg text-slate-900"
            />
            <input
              type="text"
              placeholder="Role title"
              value={newExp?.title || ''}
              onChange={(e) => setNewExp({ ...(newExp || {}), title: e.target.value })}
              className="px-3 py-1.5 bg-white border border-slate-200 rounded-lg text-slate-900"
            />
            <input
              type="text"
              placeholder="Start Date (e.g. 2023-01)"
              value={newExp?.start_date || ''}
              onChange={(e) => setNewExp({ ...(newExp || {}), start_date: e.target.value })}
              className="px-3 py-1.5 bg-white border border-slate-200 rounded-lg text-slate-900"
            />
            <input
              type="text"
              placeholder="End Date (e.g. Present)"
              value={newExp?.end_date || ''}
              onChange={(e) => setNewExp({ ...(newExp || {}), end_date: e.target.value })}
              className="px-3 py-1.5 bg-white border border-slate-200 rounded-lg text-slate-900"
            />
          </div>
          <textarea
            placeholder="Key responsibilities and technical accomplishments..."
            value={newExp?.description || ''}
            onChange={(e) => setNewExp({ ...(newExp || {}), description: e.target.value })}
            rows={2}
            className="w-full px-3 py-1.5 bg-white border border-slate-200 rounded-lg text-slate-900"
          />
          <button
            onClick={handleAddExperience}
            className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold rounded-lg text-xs cursor-pointer"
          >
            Save Experience
          </button>
        </div>
      )}

      <div className="space-y-3">
        {list.length > 0 ? (
          list.map((rawExp, idx) => {
            const isStr = typeof rawExp === 'string';
            const title = isStr ? rawExp : (typeof rawExp?.title === 'string' ? rawExp.title : rawExp?.title?.name || 'Role');
            const company = isStr ? '' : (typeof rawExp?.company === 'string' ? rawExp.company : rawExp?.company?.name || 'Company');
            const startDate = isStr ? '' : (typeof rawExp?.start_date === 'string' ? rawExp.start_date : rawExp?.start_date ? String(rawExp.start_date) : 'Past');
            const endDate = isStr ? '' : (typeof rawExp?.end_date === 'string' ? rawExp.end_date : rawExp?.end_date ? String(rawExp.end_date) : 'Present');
            const description = isStr
              ? ''
              : rawExp?.description
                ? Array.isArray(rawExp.description)
                  ? rawExp.description.map((d) => (typeof d === 'string' ? d : JSON.stringify(d))).join('\n')
                  : typeof rawExp.description === 'object'
                    ? JSON.stringify(rawExp.description)
                    : String(rawExp.description)
                : '';

            return (
              <div
                key={idx}
                className="p-3.5 rounded-xl border border-slate-100 bg-slate-50/50 hover:bg-slate-50 transition-all flex items-start justify-between gap-3 text-xs"
              >
                <div className="space-y-1 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-slate-900 text-sm">{title}</span>
                    {company && (
                      <>
                        <span className="text-slate-400">•</span>
                        <span className="text-emerald-700 font-semibold">{company}</span>
                      </>
                    )}
                  </div>
                  {(startDate || endDate) && (
                    <span className="text-slate-400 text-[11px] block">
                      {startDate} – {endDate}
                    </span>
                  )}
                  {description && <p className="text-slate-600 text-[11px] mt-1 line-clamp-2">{description}</p>}
                </div>
                <button
                  type="button"
                  onClick={() => handleRemoveExperience(idx)}
                  className="p-1 hover:bg-rose-50 text-slate-400 hover:text-rose-600 rounded-md cursor-pointer transition-colors"
                  title="Remove role"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            );
          })
        ) : (
          <div className="text-center py-6 border border-dashed border-slate-200 rounded-xl text-slate-400 text-xs">
            No experience recorded. Click &quot;Add Experience&quot; above or upload a CV.
          </div>
        )}
      </div>
    </div>
  );
}

export function EducationSection({
  education,
  showAddEdu,
  setShowAddEdu,
  newEdu,
  setNewEdu,
  handleAddEducation,
  handleRemoveEducation,
}) {
  const list = education || [];

  return (
    <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-5">
      <div className="flex items-center justify-between border-b border-slate-100 pb-3">
        <div>
          <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
            <GraduationCap className="w-5 h-5 text-emerald-600" />
            <span>Education Credentials ({list.length})</span>
          </h3>
          <p className="text-xs text-slate-500 mt-1">
            Education credentials contribute 10% to matching scores.
          </p>
        </div>
        <button
          onClick={() => setShowAddEdu(!showAddEdu)}
          className="text-xs font-semibold text-emerald-600 hover:text-emerald-700 flex items-center gap-1 cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>{showAddEdu ? 'Cancel' : 'Add Education'}</span>
        </button>
      </div>

      {showAddEdu && (
        <div className="p-4 bg-slate-50 rounded-xl border border-slate-200 space-y-3 text-xs">
          <h4 className="font-bold text-slate-800">Add New Credential</h4>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <input
              type="text"
              placeholder="Institution / University"
              value={newEdu?.institution || ''}
              onChange={(e) => setNewEdu({ ...(newEdu || {}), institution: e.target.value })}
              className="px-3 py-1.5 bg-white border border-slate-200 rounded-lg text-slate-900"
            />
            <input
              type="text"
              placeholder="Degree (e.g. B.Tech CS)"
              value={newEdu?.degree || ''}
              onChange={(e) => setNewEdu({ ...(newEdu || {}), degree: e.target.value })}
              className="px-3 py-1.5 bg-white border border-slate-200 rounded-lg text-slate-900"
            />
            <input
              type="number"
              placeholder="Graduation Year (e.g. 2024)"
              value={newEdu?.graduation_year || ''}
              onChange={(e) => setNewEdu({ ...(newEdu || {}), graduation_year: e.target.value })}
              className="px-3 py-1.5 bg-white border border-slate-200 rounded-lg text-slate-900"
            />
          </div>
          <button
            onClick={handleAddEducation}
            className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold rounded-lg text-xs cursor-pointer"
          >
            Save Education
          </button>
        </div>
      )}

      <div className="space-y-3">
        {list.length > 0 ? (
          list.map((rawEdu, idx) => {
            const isStr = typeof rawEdu === 'string';
            const degree = isStr ? rawEdu : (typeof rawEdu?.degree === 'string' ? rawEdu.degree : rawEdu?.degree?.name || 'Degree');
            const institution = isStr ? '' : (typeof rawEdu?.institution === 'string' ? rawEdu.institution : rawEdu?.institution?.name || '');
            const graduationYear = isStr ? null : (rawEdu?.graduation_year ? String(rawEdu.graduation_year) : null);

            return (
              <div
                key={idx}
                className="p-3.5 rounded-xl border border-slate-100 bg-slate-50/50 hover:bg-slate-50 transition-all flex items-start justify-between gap-3 text-xs"
              >
                <div className="space-y-0.5">
                  <span className="font-bold text-slate-900 text-sm block">{degree}</span>
                  {institution && <span className="text-slate-600">{institution}</span>}
                  {graduationYear && <span className="text-slate-400 text-[11px] block">Graduation: {graduationYear}</span>}
                </div>
                <button
                  type="button"
                  onClick={() => handleRemoveEducation(idx)}
                  className="p-1 hover:bg-rose-50 text-slate-400 hover:text-rose-600 rounded-md cursor-pointer transition-colors"
                  title="Remove education"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            );
          })
        ) : (
          <div className="text-center py-6 border border-dashed border-slate-200 rounded-xl text-slate-400 text-xs">
            No education recorded. Click &quot;Add Education&quot; above or upload a CV.
          </div>
        )}
      </div>
    </div>
  );
}
