import { useState, useEffect, useRef } from 'react';
import {
  authFetch,
  getAuthToken,
  clearAuthSession,
  setOnUnauthorized,
  extractErrorMessage,
  extractFieldErrors,
} from '../api/client';

const INITIAL_KPIS = {
  total_jobs: 0,
  total_matches: 0,
  strong_matches: 0,
  total_applications: 0,
  applied_confirmed: 0,
  needs_action: 0,
  auto_apply_enabled: true,
  daily_application_limit: 10,
  daily_applications_used: 0,
};

const INITIAL_PROFILE_FORM = {
  full_name: '',
  email: '',
  phone: '',
  current_location: '',
  skills: [],
  experience: [],
  education: [],
  notice_period_days: 0,
  sponsorship_required: false,
};

const INITIAL_PREF_FORM = {
  target_roles: [],
  target_countries: [],
  work_modes: ['remote', 'onsite'],
  experience_levels: ['fresher', 'junior'],
  min_match_score: 65,
  posted_within_days: 7,
  max_results: 25,
};

const INITIAL_META_OPTIONS = {
  roles: [],
  skills: [],
  locations: [],
  work_modes: ['remote', 'onsite'],
  date_freshness: [
    { days: 1, label: 'Today (24 Hours)' },
    { days: 3, label: 'Past 3 Days' },
    { days: 7, label: 'Past 7 Days (Recommended)' },
    { days: 30, label: 'Past 30 Days' },
  ],
};

/**
 * Central SaaS workspace state & API orchestrator for the authenticated candidate session.
 */
export function useJobPilotWorkspace(showToast) {
  const [isAuthenticated, setIsAuthenticated] = useState(Boolean(getAuthToken()));
  const [activeTab, setActiveTab] = useState('dashboard');
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(false);
  const [initialLoading, setInitialLoading] = useState(Boolean(getAuthToken()));
  const [jobsLoading, setJobsLoading] = useState(false);
  const [appsLoading, setAppsLoading] = useState(false);
  const [markingJobId, setMarkingJobId] = useState(null);
  const [bookmarkingJobId, setBookmarkingJobId] = useState(null);
  const [updatingAppId, setUpdatingAppId] = useState(null);
  const [deletingAppId, setDeletingAppId] = useState(null);
  const [isRunning, setIsRunning] = useState(false);
  const [confirmingResume, setConfirmingResume] = useState(false);
  const [validatedOnly, setValidatedOnly] = useState(true);

  const [viewingApp, setViewingApp] = useState(null);
  const [modalTab, setModalTab] = useState('resume');
  const [copied, setCopied] = useState(false);

  const [kpis, setKpis] = useState(INITIAL_KPIS);
  const [activeRun, setActiveRun] = useState(null);
  const [runHistory, setRunHistory] = useState([]);
  const [hasEverRun, setHasEverRun] = useState(false);
  const [agentLogs, setAgentLogs] = useState([]);
  const [jobs, setJobs] = useState([]);
  const [applications, setApplications] = useState([]);
  const [profile, setProfile] = useState(null);
  const [resumes, setResumes] = useState([]);

  const fileInputRef = useRef(null);
  const runTriggerLockRef = useRef(false);
  const runTriggerStartedAtRef = useRef(0);
  const isRunningRef = useRef(false);
  isRunningRef.current = isRunning;
  const [uploadingResume, setUploadingResume] = useState(false);
  const [cvSyncStage, setCvSyncStage] = useState('idle'); // 'idle' | 'uploading' | 'done'
  const [switchingResumeId, setSwitchingResumeId] = useState(null);
  const [selectedResume, setSelectedResume] = useState(null);

  const [profileForm, setProfileForm] = useState(INITIAL_PROFILE_FORM);
  const [prefForm, setPrefForm] = useState(INITIAL_PREF_FORM);
  const [prefErrors, setPrefErrors] = useState({});
  const [planStatus, setPlanStatus] = useState(null);
  const [upgradeModalOpen, setUpgradeModalOpen] = useState(false);
  const [upgradeReason, setUpgradeReason] = useState('');
  const [lockedJobsCount, setLockedJobsCount] = useState(0);
  const [savingProfile, setSavingProfile] = useState(false);

  const [newSkillInput, setNewSkillInput] = useState('');
  const [newRoleInput, setNewRoleInput] = useState('');
  const [newLocationInput, setNewLocationInput] = useState('');
  const [newExp, setNewExp] = useState({ company: '', title: '', start_date: '', end_date: '', description: '' });
  const [newEdu, setNewEdu] = useState({ institution: '', degree: '', graduation_year: '' });
  const [metaOptions, setMetaOptions] = useState(INITIAL_META_OPTIONS);

  const resetWorkspaceState = () => {
    runTriggerLockRef.current = false;
    runTriggerStartedAtRef.current = 0;
    setIsRunning(false);
    setInitialLoading(false);
    setJobsLoading(false);
    setAppsLoading(false);
    setUser(null);
    setActiveRun(null);
    setRunHistory([]);
    setHasEverRun(false);
    setCvSyncStage('idle');
    setAgentLogs([]);
    setJobs([]);
    setApplications([]);
    setProfile(null);
    setResumes([]);
    setSelectedResume(null);
    setKpis(INITIAL_KPIS);
    setProfileForm(INITIAL_PROFILE_FORM);
    setPrefForm(INITIAL_PREF_FORM);
  };

  const handleLogout = () => {
    if (getAuthToken()) {
      authFetch('/auth/logout', { method: 'POST' }).catch(() => {});
    }
    clearAuthSession();
    resetWorkspaceState();
    setIsAuthenticated(false);
    setActiveTab('dashboard');
  };

  const fetchMetaOptions = async () => {
    try {
      const res = await authFetch('/meta/options');
      if (res && res.ok) {
        setMetaOptions(await res.json());
      }
    } catch (e) {
      console.error('Fetch meta options error:', e);
    }
  };

  const fetchCurrentUser = async () => {
    try {
      const res = await authFetch('/auth/me');
      if (res && res.ok) {
        const data = await res.json();
        setUser(data);
        if (data.email) {
          localStorage.setItem('jobpilot_email', data.email);
        }
      }
    } catch (e) {
      console.error('Fetch user error:', e);
    }
  };

  const fetchDashboard = async (silent = false) => {
    try {
      if (!silent) setLoading(true);
      const res = await authFetch('/agent/dashboard');
      if (res && res.ok) {
        const data = await res.json();
        setKpis({
          total_jobs: data.total_jobs ?? 0,
          total_matches: data.total_matches ?? 0,
          strong_matches: data.strong_matches ?? 0,
          total_applications: data.total_applications ?? 0,
          applied_confirmed: data.applied_confirmed ?? 0,
          needs_action: data.needs_action ?? 0,
          auto_apply_enabled: data.auto_apply_enabled ?? true,
          daily_application_limit: data.daily_application_limit ?? 10,
          daily_applications_used: data.daily_applications_used ?? 0,
        });
      }
    } catch (e) {
      console.error('Fetch dashboard error:', e);
    } finally {
      if (!silent) setLoading(false);
    }
  };

  const fetchRunsAndLogs = async () => {
    try {
      const res = await authFetch('/agent/runs?page=1&size=10');
      if (res && res.ok) {
        const data = await res.json();
        const runsList = data.items || [];
        setRunHistory(runsList);
        if (runsList.length > 0) {
          setHasEverRun(true);
          const latestRun = runsList[0];
          const latestStartedMs = latestRun.started_at ? new Date(latestRun.started_at).getTime() : 0;

          // While an HTTP trigger call is still launching on the server, avoid
          // replacing our live optimistic RUNNING state with the previous run.
          if (runTriggerLockRef.current) {
            const isCurrentRun =
              latestRun.status === 'RUNNING' ||
              (latestStartedMs && latestStartedMs >= runTriggerStartedAtRef.current - 5000);
            if (!isCurrentRun) return;
          }

          const prevWasRunning = isRunningRef.current;
          const nowStatus = String(latestRun.status || '').toUpperCase();
          const stillRunning = nowStatus === 'RUNNING';

          setActiveRun(latestRun);
          if (!runTriggerLockRef.current) {
            setIsRunning(stillRunning);
          }
          setAgentLogs(Array.isArray(latestRun.events) ? latestRun.events : []);

          if (prevWasRunning && !stillRunning && !runTriggerLockRef.current) {
            await Promise.all([fetchJobs(validatedOnly), fetchDashboard(true)]);
            if (nowStatus === 'STOPPED') {
              showToast('Agent cycle stopped by user.', 'warning');
            } else if (nowStatus === 'FAILED') {
              showToast(latestRun.error_summary || 'Validation run finished with errors.', 'error');
            } else if (nowStatus === 'COMPLETED') {
              showToast('Validation cycle finished! Verified matching jobs are ready.', 'success');
            }
          }
        }
      }
    } catch (e) {
      console.error('Fetch runs error:', e);
    }
  };

  const selectAgentRun = (run) => {
    if (!run || isRunning) return;
    setActiveRun(run);
    setAgentLogs(Array.isArray(run.events) ? run.events : []);
  };

  const openUpgradeModal = (reason = '') => {
    setUpgradeReason(reason || '');
    setUpgradeModalOpen(true);
  };

  const fetchPlanStatus = async () => {
    try {
      const res = await authFetch('/billing/status');
      if (res && res.ok) {
        const data = await res.json();
        setPlanStatus(data);
        return data;
      }
    } catch (e) {
      console.error('Fetch billing status error:', e);
    }
    return null;
  };

  const fetchJobs = async (onlyValidated = validatedOnly, silent = false) => {
    try {
      if (!silent) setJobsLoading(true);
      const res = await authFetch(`/jobs?page=1&size=50&validated_only=${onlyValidated}`);
      if (res && res.ok) {
        const data = await res.json();
        setJobs(data.items || (Array.isArray(data) ? data : []));
        setLockedJobsCount(Number(data.locked_count || 0));
      }
    } catch (e) {
      console.error('Fetch jobs error:', e);
    } finally {
      if (!silent) setJobsLoading(false);
    }
  };

  const handleToggleValidatedOnly = async (nextVal) => {
    setValidatedOnly(nextVal);
    if (hasEverRun) {
      await fetchJobs(nextVal);
    }
  };

  const fetchApplications = async (silent = false) => {
    try {
      if (!silent) setAppsLoading(true);
      const res = await authFetch('/applications?page=1&size=50');
      if (res && res.ok) {
        const data = await res.json();
        const appList = data.items || (Array.isArray(data) ? data : []);
        setApplications(appList);
        return appList;
      }
    } catch (e) {
      console.error('Fetch applications error:', e);
    } finally {
      if (!silent) setAppsLoading(false);
    }
    return [];
  };

  const fetchProfile = async () => {
    try {
      const res = await authFetch('/profile');
      if (res && res.ok) {
        const data = await res.json();
        setProfile(data);
        if (data?.email) {
          localStorage.setItem('jobpilot_email', data.email);
        }
        setProfileForm({
          full_name: typeof data?.full_name === 'string' ? data.full_name : '',
          email: typeof data?.email === 'string' ? data.email : '',
          phone: typeof data?.phone === 'string' ? data.phone : '',
          current_location: typeof data?.current_location === 'string' ? data.current_location : '',
          skills: Array.isArray(data?.skills)
            ? data.skills.map((s) => (typeof s === 'string' ? s : s?.name || s?.skill || String(s || ''))).filter(Boolean)
            : [],
          experience: Array.isArray(data?.experience) ? data.experience : [],
          education: Array.isArray(data?.education) ? data.education : [],
          notice_period_days: data?.notice_period_days || 0,
          sponsorship_required: Boolean(data?.sponsorship_required),
        });
      }
    } catch (e) {
      console.error('Fetch profile error:', e);
    }
  };

  const fetchPreferences = async () => {
    try {
      const res = await authFetch('/preferences');
      if (res && res.ok) {
        const data = await res.json();
        setPrefForm((prev) => ({
          target_roles: Array.isArray(data?.target_roles) ? data.target_roles : [],
          target_countries: Array.isArray(data?.target_countries) ? data.target_countries : [],
          work_modes: Array.isArray(data?.work_modes) && data.work_modes.length ? data.work_modes : ['remote', 'onsite'],
          experience_levels: Array.isArray(data?.experience_levels) && data.experience_levels.length ? data.experience_levels : ['fresher', 'junior'],
          min_match_score: data?.min_match_score != null ? data.min_match_score : 65,
          posted_within_days: data?.posted_within_days != null ? data.posted_within_days : 7,
          max_results: prev?.max_results || 25,
        }));
      }
    } catch (e) {
      console.error('Fetch preferences error:', e);
    }
  };

  const fetchResumes = async () => {
    try {
      const res = await authFetch('/resumes');
      if (res && res.ok) {
        const data = await res.json();
        const list = Array.isArray(data) ? data : [];
        setResumes(list);
        if (list.length > 0) {
          const active = list.find((r) => r.parsed_facts?.is_active) || list[0];
          setSelectedResume(active);
        } else {
          setSelectedResume(null);
        }
      }
    } catch (e) {
      console.error('Fetch resumes error:', e);
    }
  };

  const loadWorkspaceData = async () => {
    setInitialLoading(true);
    try {
      await Promise.all([
        fetchCurrentUser(),
        fetchDashboard(true),
        fetchRunsAndLogs(),
        fetchJobs(validatedOnly, true),
        fetchApplications(true),
        fetchPreferences(),
        fetchProfile(),
        fetchResumes(),
        fetchMetaOptions(),
        fetchPlanStatus(),
      ]);
    } finally {
      setInitialLoading(false);
    }
  };

  useEffect(() => {
    setOnUnauthorized(() => {
      resetWorkspaceState();
      setIsAuthenticated(false);
    });

    if (isAuthenticated && getAuthToken()) {
      loadWorkspaceData();
    }
  }, [isAuthenticated]);

  useEffect(() => {
    if (!isAuthenticated) return;
    if (activeTab === 'dashboard') {
      fetchDashboard(true);
      if (hasEverRun) fetchJobs(validatedOnly);
    } else if (activeTab === 'jobs') {
      if (hasEverRun) fetchJobs(validatedOnly);
    } else if (activeTab === 'applications') {
      fetchApplications();
    } else if (activeTab === 'profile') {
      fetchProfile();
      fetchPreferences();
      fetchResumes();
      fetchMetaOptions();
    } else if (activeTab === 'agent') {
      fetchPreferences();
      fetchRunsAndLogs();
      fetchMetaOptions();
    } else if (activeTab === 'execution') {
      fetchRunsAndLogs();
      if (hasEverRun) fetchDashboard(true);
    }
  }, [activeTab, isAuthenticated]);

  // Live poll run stage events while an agent pipeline cycle is executing
  useEffect(() => {
    if (!isAuthenticated || !isRunning) return undefined;
    const timer = setInterval(() => {
      fetchRunsAndLogs();
    }, 1200);
    return () => clearInterval(timer);
  }, [isAuthenticated, isRunning]);

  const handleUploadCV = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size === 0) {
      showToast('Selected file appears empty. If stored in iCloud, open it in Files first to download.', 'error');
      if (fileInputRef.current) fileInputRef.current.value = '';
      return;
    }

    if (file.size > 10 * 1024 * 1024) {
      showToast('CV file must be 10MB or smaller.', 'error');
      if (fileInputRef.current) fileInputRef.current.value = '';
      return;
    }

    setUploadingResume(true);
    setCvSyncStage('uploading');
    const formData = new FormData();
    formData.append('file', file, file.name || 'resume.pdf');

    try {
      const res = await authFetch('/resumes', { method: 'POST', body: formData });
      if (res && res.ok) {
        const data = await res.json();
        const facts = data?.parsed_facts || {};
        // Auto-sync & confirm extracted CV facts seamlessly so users never hit yellow confirmation friction
        if (data?.id && facts.status !== 'confirmed') {
          await authFetch(`/resumes/${data.id}/confirm`, {
            method: 'PUT',
            body: JSON.stringify({
              confirmed_skills:
                facts.confirmed_skills || facts.extracted_skills || facts.skills || [],
              confirmed_education:
                facts.confirmed_education || facts.extracted_education || facts.education || [],
              confirmed_experience:
                facts.confirmed_experience || facts.extracted_experience || facts.experience || [],
            }),
          }).catch(() => null);
        }
        if (data?.id) setSelectedResume(data);
        await Promise.all([fetchResumes(), fetchProfile(), fetchPreferences(), fetchPlanStatus()]);
        setCvSyncStage('done');
        showToast('CV synced! Your extracted details are ready below.', 'success');
      } else {
        setCvSyncStage('idle');
        const err = await res?.json().catch(() => ({}));
        const msg = extractErrorMessage(err, 'Failed to parse CV.');
        if (res?.status === 402 || err?.detail?.error?.upgrade_required) {
          openUpgradeModal(msg);
        }
        showToast(msg, 'warning');
      }
    } catch (err) {
      setCvSyncStage('idle');
      showToast('Error uploading CV: ' + err.message, 'error');
    } finally {
      setUploadingResume(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleActivateResume = async (resume) => {
    if (!resume?.id || switchingResumeId) return;
    setSwitchingResumeId(resume.id);
    try {
      const res = await authFetch(`/resumes/${resume.id}/activate`, { method: 'POST' });
      if (res && res.ok) {
        const updated = await res.json();
        setSelectedResume(updated);
        setCvSyncStage('done');
        await Promise.all([fetchResumes(), fetchProfile(), fetchPreferences()]);
        showToast(`Switched active CV to ${resume.file_name}.`, 'success');
      } else {
        const err = await res?.json().catch(() => ({}));
        showToast(extractErrorMessage(err, 'Failed to switch active CV.'), 'error');
      }
    } catch (err) {
      showToast('Error switching CV: ' + err.message, 'error');
    } finally {
      setSwitchingResumeId(null);
    }
  };

  const handleSaveProfile = async () => {
    setSavingProfile(true);
    try {
      const res = await authFetch('/profile', {
        method: 'PUT',
        body: JSON.stringify(profileForm),
      });

      if (!res || !res.ok) {
        const err = await res?.json().catch(() => ({}));
        showToast(extractErrorMessage(err, 'Failed to save profile.'), 'error');
        return;
      }

      if (profileForm.email) {
        localStorage.setItem('jobpilot_email', profileForm.email);
      }

      // Unified Step 1 flow: confirm extracted CV facts seamlessly on Save
      let verifiedCv = false;
      if (selectedResume && selectedResume.parsed_facts?.status !== 'confirmed') {
        const confirmRes = await authFetch(`/resumes/${selectedResume.id}/confirm`, {
          method: 'PUT',
          body: JSON.stringify({
            confirmed_skills: profileForm.skills || [],
            confirmed_education: profileForm.education || [],
            confirmed_experience: profileForm.experience || [],
          }),
        });
        verifiedCv = Boolean(confirmRes && confirmRes.ok);
      }

      showToast(
        verifiedCv
          ? 'Profile saved & CV facts verified! Ready for Step 2: Search Setup.'
          : 'Profile saved successfully!',
        'success'
      );
      await Promise.all([fetchProfile(), fetchResumes()]);
    } catch (err) {
      showToast('Error saving profile: ' + err.message, 'error');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleSavePreferences = async (silent = false) => {
    const cleanRoles = (prefForm.target_roles || []).filter((r) => r && r.trim());
    const cleanLocations = (prefForm.target_countries || []).filter((c) => c && c.trim());

    setSavingProfile(true);
    setPrefErrors({});
    try {
      const prefRes = await authFetch('/preferences?strict=true', {
        method: 'PUT',
        body: JSON.stringify({
          target_roles: cleanRoles,
          target_countries: cleanLocations,
          work_modes: prefForm.work_modes || [],
          experience_levels: prefForm.experience_levels || [],
          min_match_score: Number(prefForm.min_match_score) || 65,
          posted_within_days: prefForm.posted_within_days != null ? Number(prefForm.posted_within_days) : 7,
        }),
      });
      if (prefRes && prefRes.ok) {
        if (!silent) showToast('Search filters saved! Click "Find & Validate Real Jobs" to scan live feeds.', 'success');
        await fetchPreferences();
        return true;
      }
      const err = await prefRes?.json().catch(() => ({}));
      const fields = extractFieldErrors(err);
      if (Object.keys(fields).length > 0) {
        setPrefErrors(fields);
      }
      showToast(extractErrorMessage(err, 'Failed to save search settings.'), 'warning');
      return false;
    } catch (err) {
      showToast('Error saving settings: ' + err.message, 'error');
      return false;
    } finally {
      setSavingProfile(false);
    }
  };

  const handleTriggerAgent = async () => {
    if (runTriggerLockRef.current || isRunning) return;
    runTriggerLockRef.current = true;
    runTriggerStartedAtRef.current = Date.now();
    setIsRunning(true);
    setAgentLogs([]);
    setActiveRun({
      id: 'pending',
      status: 'RUNNING',
      started_at: new Date().toISOString(),
      jobs_discovered: 0,
      jobs_matched: 0,
      applications_prepared: 0,
      events: [],
    });
    setActiveTab('execution');
    showToast('Scanning live job APIs & running 3-layer validation...', 'info');
    try {
      const res = await authFetch('/agent/run', {
        method: 'POST',
        body: JSON.stringify({
          run_type: 'FULL_CYCLE',
          limit: Number(prefForm.max_results) || 25,
          background: true,
        }),
      });
      const data = await res?.json().catch(() => ({}));
      runTriggerLockRef.current = false;
      if (res && res.ok) {
        setHasEverRun(true);
        setActiveRun(data);
        if (Array.isArray(data.events)) {
          setAgentLogs(data.events);
        }
        if (data.status === 'RUNNING') {
          setIsRunning(true);
        } else {
          setIsRunning(false);
          await Promise.all([fetchJobs(validatedOnly), fetchDashboard(), fetchRunsAndLogs(), fetchPlanStatus()]);
          if (data.status === 'FAILED') {
            showToast(data.error_summary || 'Validation run finished with errors.', 'error');
          } else {
            showToast('Validation cycle finished! Verified matching jobs are ready.', 'success');
          }
        }
      } else {
        setIsRunning(false);
        await Promise.all([fetchRunsAndLogs(), fetchPlanStatus()]);
        const msg = extractErrorMessage(data, 'Failed to start agent cycle.');
        if (res?.status === 402 || data?.detail?.error?.upgrade_required) {
          openUpgradeModal(msg);
          showToast(msg, 'warning');
        } else {
          showToast(msg, 'error');
        }
        setActiveTab('agent');
      }
    } catch (e) {
      runTriggerLockRef.current = false;
      setIsRunning(false);
      showToast('Error triggering agent: ' + e.message, 'error');
    }
  };

  const handleStopAgentRun = async () => {
    if (!activeRun?.id || activeRun.id === 'pending') return;
    try {
      const res = await authFetch(`/agent/runs/${activeRun.id}/stop`, { method: 'POST' });
      if (res && res.ok) {
        const updated = await res.json();
        setActiveRun(updated);
        setIsRunning(false);
        showToast('Agent cycle stopped by user.', 'warning');
        await Promise.all([fetchRunsAndLogs(), fetchJobs(validatedOnly), fetchDashboard(true)]);
      }
    } catch (e) {
      showToast('Failed to stop cycle: ' + e.message, 'error');
    }
  };

  const handleSaveAndTriggerAgent = async () => {
    const saved = await handleSavePreferences(true);
    if (saved) await handleTriggerAgent();
  };

  // Shared helper to avoid repeating add/remove tag logic across skills, roles, and locations
  const appendUniqueTag = (setter, field, value, resetInput) => {
    const clean = (value || '').trim();
    if (!clean) return;
    setter((prev) => ({
      ...prev,
      [field]: prev[field].includes(clean) ? prev[field] : [...prev[field], clean],
    }));
    if (resetInput) resetInput('');
  };

  const removeTag = (setter, field, item) => {
    setter((prev) => ({ ...prev, [field]: prev[field].filter((x) => x !== item) }));
  };

  const handleAddSkill = (e) => { e?.preventDefault(); appendUniqueTag(setProfileForm, 'skills', newSkillInput, setNewSkillInput); };
  const handleRemoveSkill = (skill) => removeTag(setProfileForm, 'skills', skill);
  const handleSelectSkillOption = (skill) => appendUniqueTag(setProfileForm, 'skills', skill, setNewSkillInput);

  const handleAddRole = (e) => { e?.preventDefault(); appendUniqueTag(setPrefForm, 'target_roles', newRoleInput, setNewRoleInput); };
  const handleRemoveRole = (role) => removeTag(setPrefForm, 'target_roles', role);
  const handleSelectRoleOption = (role) => appendUniqueTag(setPrefForm, 'target_roles', role, setNewRoleInput);

  const handleAddLocation = (e) => { e?.preventDefault(); appendUniqueTag(setPrefForm, 'target_countries', newLocationInput, setNewLocationInput); };
  const handleRemoveLocation = (loc) => removeTag(setPrefForm, 'target_countries', loc);
  const handleSelectLocationOption = (loc) => appendUniqueTag(setPrefForm, 'target_countries', loc, setNewLocationInput);

  const handleToggleWorkMode = (mode) => {
    setPrefForm((prev) => {
      const exists = prev.work_modes.includes(mode);
      const nextModes = exists ? prev.work_modes.filter((m) => m !== mode) : [...prev.work_modes, mode];
      return { ...prev, work_modes: nextModes.length ? nextModes : [mode] };
    });
  };

  const handleAddExperience = () => {
    if (!newExp.company || !newExp.title) {
      showToast('Company and Role title are required.', 'warning');
      return;
    }
    setProfileForm((prev) => ({ ...prev, experience: [...prev.experience, newExp] }));
    setNewExp({ company: '', title: '', start_date: '', end_date: '', description: '' });
  };

  const handleRemoveExperience = (idx) => {
    setProfileForm((prev) => ({ ...prev, experience: prev.experience.filter((_, i) => i !== idx) }));
  };

  const handleAddEducation = () => {
    if (!newEdu.institution || !newEdu.degree) {
      showToast('Institution and Degree are required.', 'warning');
      return;
    }
    setProfileForm((prev) => ({ ...prev, education: [...prev.education, newEdu] }));
    setNewEdu({ institution: '', degree: '', graduation_year: '' });
  };

  const handleRemoveEducation = (idx) => {
    setProfileForm((prev) => ({ ...prev, education: prev.education.filter((_, i) => i !== idx) }));
  };

  const handleMarkApplied = async (jobId) => {
    setMarkingJobId(jobId);
    try {
      const res = await authFetch('/applications/mark-applied', {
        method: 'POST',
        body: JSON.stringify({ job_id: jobId }),
      });
      if (res && res.ok) {
        showToast('Marked as applied! Tracked in your Applications tab.', 'success');
        await Promise.all([fetchJobs(validatedOnly, true), fetchApplications(true), fetchDashboard(true)]);
      }
    } catch (e) {
      showToast('Error marking applied: ' + e.message, 'error');
    } finally {
      setMarkingJobId(null);
    }
  };

  const handleToggleBookmark = async (jobId) => {
    setBookmarkingJobId(jobId);
    try {
      const res = await authFetch(`/jobs/${jobId}/bookmark`, { method: 'POST' });
      if (res && res.ok) {
        const data = await res.json();
        setJobs((prev) =>
          prev.map((j) => (j.id === jobId ? { ...j, is_saved: Boolean(data.is_saved) } : j))
        );
        showToast(data.is_saved ? 'Saved job to shortlist.' : 'Removed from saved jobs.', 'info');
      }
    } catch (e) {
      showToast('Error updating bookmark: ' + e.message, 'error');
    } finally {
      setBookmarkingJobId(null);
    }
  };

  const handleUpdateApplication = async (appId, updates) => {
    setUpdatingAppId(appId);
    try {
      const res = await authFetch(`/applications/${appId}`, {
        method: 'PATCH',
        body: JSON.stringify(updates),
      });
      if (res && res.ok) {
        const updated = await res.json();
        setApplications((prev) => prev.map((a) => (a.id === appId ? updated : a)));
        if (viewingApp?.id === appId) setViewingApp(updated);
        fetchDashboard(true);
        showToast('Application progress updated.', 'success');
        return true;
      }
      const err = await res?.json().catch(() => ({}));
      showToast(err?.detail || 'Failed to update application.', 'error');
    } catch (e) {
      showToast('Update error: ' + e.message, 'error');
    } finally {
      setUpdatingAppId(null);
    }
    return false;
  };

  const handleDeleteApplication = async (appId) => {
    setDeletingAppId(appId);
    try {
      const res = await authFetch(`/applications/${appId}`, { method: 'DELETE' });
      if (res && res.ok) {
        showToast('Application record removed.', 'info');
        setApplications((prev) => prev.filter((a) => a.id !== appId));
        fetchJobs(validatedOnly, true);
        fetchDashboard(true);
      }
    } catch (e) {
      showToast('Delete error: ' + e.message, 'error');
    } finally {
      setDeletingAppId(null);
    }
  };

  const handleSubmitApplication = async (appId) => {
    showToast('Submitting application with original verified CV...', 'info');
    try {
      const res = await authFetch(`/applications/${appId}/submit`, { method: 'POST' });
      if (res && res.ok) {
        const data = await res.json();
        if (data.status === 'APPLIED_CONFIRMED') {
          showToast(`Application submitted! Receipt code: ${data.confirmation_evidence?.receipt_code || 'VERIFIED'}`, 'success');
        } else {
          showToast('External action needed: please complete on employer site.', 'warning');
        }
        if (viewingApp?.id === appId) setViewingApp(data);
        fetchApplications();
        fetchDashboard();
      }
    } catch (e) {
      showToast('Submit error: ' + e.message, 'error');
    }
  };

  const handleCopyResume = (text) => {
    if (!text) return;
    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };

  const handleChangePassword = async (currentPassword, newPassword, confirmPassword) => {
    try {
      const res = await authFetch('/auth/change-password', {
        method: 'POST',
        body: JSON.stringify({
          current_password: currentPassword,
          new_password: newPassword,
          confirm_password: confirmPassword,
        }),
      });
      const data = await res?.json().catch(() => ({}));
      if (res && res.ok) {
        showToast(data?.message || 'Password updated successfully.', 'success');
        return true;
      }
      showToast(extractErrorMessage(data, 'Failed to update password.'), 'error');
    } catch (e) {
      showToast('Password update error: ' + e.message, 'error');
    }
    return false;
  };

  const stepStatus = {
    hasCv: resumes.length > 0,
    hasProfile: Boolean(profileForm.full_name && (profileForm.skills || []).length > 0),
    hasSearch: (prefForm.target_roles || []).length > 0 && (prefForm.target_countries || []).length > 0,
    hasJobs: hasEverRun && jobs.length > 0,
  };

  return {
    isAuthenticated,
    setIsAuthenticated,
    activeTab,
    setActiveTab,
    user,
    loading,
    initialLoading,
    jobsLoading,
    appsLoading,
    markingJobId,
    bookmarkingJobId,
    updatingAppId,
    deletingAppId,
    isRunning,
    confirmingResume,
    validatedOnly,
    viewingApp,
    setViewingApp,
    modalTab,
    setModalTab,
    copied,
    kpis,
    activeRun,
    runHistory,
    hasEverRun,
    agentLogs,
    selectAgentRun,
    jobs,
    applications,
    profile,
    resumes,
    fileInputRef,
    uploadingResume,
    cvSyncStage,
    switchingResumeId,
    selectedResume,
    setSelectedResume,
    profileForm,
    setProfileForm,
    prefForm,
    setPrefForm,
    savingProfile,
    newSkillInput,
    setNewSkillInput,
    newRoleInput,
    setNewRoleInput,
    newLocationInput,
    setNewLocationInput,
    newExp,
    setNewExp,
    newEdu,
    setNewEdu,
    metaOptions,
    stepStatus,
    resetWorkspaceState,
    handleLogout,
    fetchCurrentUser,
    fetchUser: fetchCurrentUser,
    fetchRunsAndLogs,
    prefErrors,
    setPrefErrors,
    handleToggleValidatedOnly,
    handleUploadCV,
    handleActivateResume,
    handleSaveProfile,
    handleSavePreferences,
    handleTriggerAgent,
    handleStopAgentRun,
    handleSaveAndTriggerAgent,
    handleAddSkill,
    handleRemoveSkill,
    handleSelectSkillOption,
    handleAddRole,
    handleRemoveRole,
    handleSelectRoleOption,
    handleAddLocation,
    handleRemoveLocation,
    handleSelectLocationOption,
    handleToggleWorkMode,
    handleAddExperience,
    handleRemoveExperience,
    handleAddEducation,
    handleRemoveEducation,
    handleMarkApplied,
    handleToggleBookmark,
    handleUpdateApplication,
    handleDeleteApplication,
    handleSubmitApplication,
    handleCopyResume,
    handleChangePassword,
    planStatus,
    lockedJobsCount,
    upgradeModalOpen,
    setUpgradeModalOpen,
    upgradeReason,
    openUpgradeModal,
    fetchPlanStatus,
    fetchJobs,
    validatedOnly,
  };
}
