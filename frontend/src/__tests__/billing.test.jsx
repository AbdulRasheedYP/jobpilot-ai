import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import UpgradeModal from '../components/modals/UpgradeModal';
import JobsTab from '../components/jobs/JobsTab';

describe('Billing Plans & Locked Teaser Cards', () => {
  it('renders UpgradeModal with Starter Free, Sprint Pack, and Pro Career', () => {
    const planStatus = {
      plan_tier: 'free',
      plan_name: 'Starter Free',
      cv_used: 2,
      cv_limit: 2,
      daily_runs_used: 1,
      daily_runs_limit: 1,
      extra_run_credits: 0,
      razorpay_enabled: false,
      plans: [
        {
          id: 'free',
          name: 'Starter Free',
          price_inr: 0,
          billing_type: 'free',
          tagline: 'Daily real matches',
          features: ['2 CV uploads'],
        },
        {
          id: 'sprint',
          name: 'Sprint Pack',
          price_inr: 149,
          billing_type: 'one_time',
          tagline: 'Pay once',
          features: ['+10 anytime extra runs'],
          highlighted: true,
        },
        {
          id: 'pro',
          name: 'Pro Career',
          price_inr: 299,
          billing_type: 'monthly',
          tagline: 'Full power',
          features: ['5 daily runs'],
        },
      ],
    };

    render(
      <UpgradeModal
        isOpen={true}
        onClose={vi.fn()}
        planStatus={planStatus}
        reason="Today's free run is used."
        showToast={vi.fn()}
      />
    );

    expect(screen.getByText('Starter Free')).toBeInTheDocument();
    expect(screen.getByText('Sprint Pack')).toBeInTheDocument();
    expect(screen.getByText('Pro Career')).toBeInTheDocument();
    expect(screen.getByText("Today's free run is used.")).toBeInTheDocument();
  });

  it('renders unlocked validated job cards cleanly without locked teaser CTA', () => {
    const jobs = [
      {
        id: 'job-open-1',
        title: 'Python Developer',
        company_name: 'Acme Global',
        location: 'Remote',
        match_score: 88,
        skills_required: ['Python'],
        validation_steps: [],
        decision_reasons: [],
        is_locked: false,
        application_url: 'https://acme.example.com/apply',
      },
    ];

    render(
      <JobsTab
        jobs={jobs}
        loading={false}
        initialLoading={false}
        hasEverRun={true}
        setActiveTab={vi.fn()}
        validatedOnly={true}
        onToggleValidatedOnly={vi.fn()}
      />
    );

    expect(screen.getByText('Acme Global')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Apply on Official Link/i })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Unlock Employer & Apply/i })).not.toBeInTheDocument();
  });
});
