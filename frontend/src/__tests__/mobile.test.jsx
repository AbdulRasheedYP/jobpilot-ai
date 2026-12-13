import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import Navbar from '../components/layout/Navbar';
import ApplicationsTab from '../components/applications/ApplicationsTab';

describe('Mobile Navigation & Responsive Applications', () => {
  it('opens mobile left drawer menu and switches tabs cleanly without bottom bar', () => {
    const setActiveTab = vi.fn();
    render(
      <Navbar
        activeTab="dashboard"
        setActiveTab={setActiveTab}
        isRunning={false}
        initialLoading={false}
        user={{ full_name: 'Arjun Nair', email: 'arjun@gmail.com' }}
        onLogout={vi.fn()}
        counts={{ jobsCount: 4, appsCount: 1 }}
      >
        <div>Workspace Content</div>
      </Navbar>
    );

    expect(screen.queryByRole('navigation', { name: 'Mobile Navigation' })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Open menu' }));
    const drawerJobButtons = screen.getAllByRole('button', { name: /4\. Validated Jobs/i });
    fireEvent.click(drawerJobButtons[drawerJobButtons.length - 1]);
    expect(setActiveTab).toHaveBeenCalledWith('jobs');
  });

  it('renders mobile cards and desktop table for tracked applications', () => {
    const sampleApps = [
      {
        id: 'app-1',
        job_id: 'job-1',
        status: 'APPLIED_CONFIRMED',
        pipeline_stage: 'INTERVIEWING',
        notes: 'HR round tomorrow',
        created_at: '2026-12-13T10:00:00Z',
        job: {
          title: 'Python Backend Engineer',
          company_name: 'Acme Global',
          source_name: 'JSearch',
          application_url: 'https://acme.example.com/apply',
        },
      },
    ];

    render(
      <ApplicationsTab
        applications={sampleApps}
        resumes={[]}
        appsLoading={false}
        initialLoading={false}
        setViewingApp={vi.fn()}
        setModalTab={vi.fn()}
        handleUpdateApplication={vi.fn()}
        handleDeleteApplication={vi.fn()}
        setActiveTab={vi.fn()}
      />
    );

    expect(screen.getAllByText('Python Backend Engineer').length).toBeGreaterThanOrEqual(2);
    expect(screen.getAllByText('HR round tomorrow').length).toBeGreaterThanOrEqual(2);
  });
});
