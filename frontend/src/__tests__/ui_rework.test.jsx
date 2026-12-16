import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import Navbar from '../components/layout/Navbar';
import DashboardTab from '../components/dashboard/DashboardTab';
import ProfileTab from '../components/profile/ProfileTab';

describe('Header Profile Menu, Dark Mode, Guided Onboarding & Minimal CV Rework', () => {
  it('renders user menu & dark mode toggle in top-right header with Account Security action', () => {
    const onLogout = vi.fn();
    const onToggleDarkMode = vi.fn();
    const onOpenSecurity = vi.fn();
    const setActiveTab = vi.fn();

    render(
      <Navbar
        activeTab="dashboard"
        setActiveTab={setActiveTab}
        isRunning={false}
        initialLoading={false}
        user={{ full_name: 'Rasheed YP', email: 'rasheed@example.com', email_verified: true }}
        onLogout={onLogout}
        darkMode={false}
        onToggleDarkMode={onToggleDarkMode}
        onOpenSecurity={onOpenSecurity}
      >
        <div>Body</div>
      </Navbar>
    );

    const darkBtn = screen.getByRole('button', { name: /Switch to dark mode/i });
    fireEvent.click(darkBtn);
    expect(onToggleDarkMode).toHaveBeenCalledTimes(1);

    const menuTrigger = screen.getByRole('button', { name: /User account menu/i });
    fireEvent.click(menuTrigger);

    expect(screen.getByRole('menuitem', { name: /Candidate Profile/i })).toBeInTheDocument();
    const securityItem = screen.getByRole('menuitem', { name: /Account & Security/i });
    fireEvent.click(securityItem);
    expect(onOpenSecurity).toHaveBeenCalledTimes(1);

    // Re-open menu to verify Sign Out is in top-right dropdown and not bottom-left sidebar
    fireEvent.click(menuTrigger);
    fireEvent.click(screen.getByRole('menuitem', { name: /Sign Out/i }));
    expect(onLogout).toHaveBeenCalledTimes(1);
  });

  it('shows focused Step 1 spotlight banner on Dashboard for first-time users', () => {
    const setActiveTab = vi.fn();
    render(
      <DashboardTab
        kpis={{ total_matches: 0, strong_matches: 0, applied_confirmed: 0 }}
        jobs={[]}
        setActiveTab={setActiveTab}
        hasEverRun={false}
        initialLoading={false}
        stepStatus={{ hasCv: false, hasProfile: false, hasSearch: false, hasJobs: false }}
        skillsCount={0}
      />
    );

    expect(screen.getByText(/Start Here • Step 1 of 3/i)).toBeInTheDocument();
    expect(screen.getByText(/Start here: Upload your CV/i)).toBeInTheDocument();
    expect(screen.getByText('1. Upload CV')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /2\. Search Rules/i })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Upload CV Now/i }));
    expect(setActiveTab).toHaveBeenCalledWith('profile');
  });

  it('renders reworked ProfileTab without Account Security nav or yellow verify friction and switches old CV', () => {
    const handleActivateResume = vi.fn();
    render(
      <ProfileTab
        metaOptions={{ skills: ['Python', 'FastAPI'] }}
        profileForm={{
          full_name: 'Rasheed YP',
          email: 'rasheed@example.com',
          current_location: 'Kochi, India',
          skills: ['Python', 'FastAPI', 'React'],
          experience: [{ title: 'Backend Developer', company: 'TechCorp' }],
          education: [{ degree: 'B.Tech CSE', institution: 'KTU' }],
        }}
        setProfileForm={vi.fn()}
        resumes={[
          {
            id: 'res-2',
            file_name: 'Newer_CV.pdf',
            file_size: 102400,
            created_at: '2026-12-16T10:00:00Z',
            parsed_facts: { status: 'confirmed', is_active: true, extracted_skills: ['Python', 'FastAPI', 'React'] },
          },
          {
            id: 'res-1',
            file_name: 'Older_CV.pdf',
            file_size: 92400,
            created_at: '2026-12-15T10:00:00Z',
            parsed_facts: { status: 'confirmed', is_active: false, extracted_skills: ['Java', 'Spring'] },
          },
        ]}
        selectedResume={{
          id: 'res-2',
          file_name: 'Newer_CV.pdf',
          parsed_facts: { status: 'confirmed', is_active: true, extracted_skills: ['Python', 'FastAPI', 'React'] },
        }}
        setSelectedResume={vi.fn()}
        fileInputRef={{ current: null }}
        uploadingResume={false}
        cvSyncStage="done"
        initialLoading={false}
        handleUploadCV={vi.fn()}
        handleActivateResume={handleActivateResume}
        handleSaveProfile={vi.fn()}
        savingProfile={false}
        setActiveTab={vi.fn()}
        handleAddSkill={vi.fn()}
        handleRemoveSkill={vi.fn()}
        handleSelectSkillOption={vi.fn()}
        newSkillInput=""
        setNewSkillInput={vi.fn()}
        handleAddExperience={vi.fn()}
        handleRemoveExperience={vi.fn()}
        newExp={{}}
        setNewExp={vi.fn()}
        handleAddEducation={vi.fn()}
        handleRemoveEducation={vi.fn()}
        newEdu={{}}
        setNewEdu={vi.fn()}
      />
    );

    expect(screen.queryByText(/Account Security/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Save & Verify Profile/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Needs Save/i)).not.toBeInTheDocument();

    expect(screen.getByText(/Done • Synced/i)).toBeInTheDocument();
    expect(screen.getByText('Synced From Your CV')).toBeInTheDocument();
    expect(screen.getByText(/Backend Developer/i)).toBeInTheDocument();
    expect(screen.getByText(/B\.Tech CSE/i)).toBeInTheDocument();
    expect(screen.getByText(/2 skills/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Use This/i }));
    expect(handleActivateResume).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'res-1', file_name: 'Older_CV.pdf' })
    );
  });
});
