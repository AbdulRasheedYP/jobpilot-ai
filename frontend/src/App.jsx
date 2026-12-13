import React from 'react';
import { useToast } from './hooks/useToast';
import { useJobPilotWorkspace } from './hooks/useJobPilotWorkspace';
import AuthPage from './components/auth/AuthPage';
import Navbar from './components/layout/Navbar';
import Toast from './components/layout/Toast';
import DashboardTab from './components/dashboard/DashboardTab';
import JobsTab from './components/jobs/JobsTab';
import ApplicationsTab from './components/applications/ApplicationsTab';
import ProfileTab from './components/profile/ProfileTab';
import AgentSettingsTab from './components/agent/AgentSettingsTab';
import AgentExecutionTab from './components/agent/AgentExecutionTab';
import ApplicationDetailModal from './components/modals/ApplicationDetailModal';

export default function App() {
  const { toast, showToast } = useToast();
  const ws = useJobPilotWorkspace(showToast);

  if (!ws.isAuthenticated) {
    return (
      <>
        <Toast toast={toast} />
        <AuthPage
          onAuthSuccess={() => {
            ws.resetWorkspaceState();
            ws.setIsAuthenticated(true);
            ws.setActiveTab('dashboard');
          }}
        />
      </>
    );
  }

  return (
    <>
      <Toast toast={toast} />

      <Navbar
        activeTab={ws.activeTab}
        setActiveTab={ws.setActiveTab}
        isRunning={ws.isRunning}
        user={ws.user}
        onLogout={ws.handleLogout}
        stepStatus={ws.stepStatus}
        counts={{
          jobsCount: ws.jobs.length,
          appsCount: ws.applications.length,
        }}
      >
        {ws.activeTab === 'dashboard' && (
          <DashboardTab
            kpis={ws.kpis}
            jobs={ws.jobs}
            setActiveTab={ws.setActiveTab}
            hasEverRun={ws.hasEverRun}
            stepStatus={ws.stepStatus}
            skillsCount={(ws.profileForm?.skills || []).length}
          />
        )}

        {ws.activeTab === 'jobs' && (
          <JobsTab
            jobs={ws.jobs}
            loading={ws.loading}
            handleMarkApplied={ws.handleMarkApplied}
            handleToggleBookmark={ws.handleToggleBookmark}
            hasEverRun={ws.hasEverRun}
            setActiveTab={ws.setActiveTab}
            validatedOnly={ws.validatedOnly}
            onToggleValidatedOnly={ws.handleToggleValidatedOnly}
          />
        )}

        {ws.activeTab === 'applications' && (
          <ApplicationsTab
            applications={ws.applications}
            resumes={ws.resumes}
            setViewingApp={ws.setViewingApp}
            setModalTab={ws.setModalTab}
            handleUpdateApplication={ws.handleUpdateApplication}
            handleDeleteApplication={ws.handleDeleteApplication}
            setActiveTab={ws.setActiveTab}
          />
        )}

        {ws.activeTab === 'profile' && (
          <ProfileTab
            metaOptions={ws.metaOptions}
            profileForm={ws.profileForm}
            setProfileForm={ws.setProfileForm}
            resumes={ws.resumes}
            selectedResume={ws.selectedResume}
            setSelectedResume={ws.setSelectedResume}
            fileInputRef={ws.fileInputRef}
            uploadingResume={ws.uploadingResume}
            handleUploadCV={ws.handleUploadCV}
            handleSaveProfile={ws.handleSaveProfile}
            savingProfile={ws.savingProfile}
            setActiveTab={ws.setActiveTab}
            handleAddSkill={ws.handleAddSkill}
            handleRemoveSkill={ws.handleRemoveSkill}
            handleSelectSkillOption={ws.handleSelectSkillOption}
            newSkillInput={ws.newSkillInput}
            setNewSkillInput={ws.setNewSkillInput}
            handleAddExperience={ws.handleAddExperience}
            handleRemoveExperience={ws.handleRemoveExperience}
            newExp={ws.newExp}
            setNewExp={ws.setNewExp}
            handleAddEducation={ws.handleAddEducation}
            handleRemoveEducation={ws.handleRemoveEducation}
            newEdu={ws.newEdu}
            setNewEdu={ws.setNewEdu}
            handleChangePassword={ws.handleChangePassword}
          />
        )}

        {ws.activeTab === 'agent' && (
          <AgentSettingsTab
            metaOptions={ws.metaOptions}
            prefForm={ws.prefForm}
            setPrefForm={ws.setPrefForm}
            handleSavePreferences={ws.handleSavePreferences}
            handleSaveAndTriggerAgent={ws.handleSaveAndTriggerAgent}
            savingProfile={ws.savingProfile}
            isRunning={ws.isRunning}
            handleAddRole={ws.handleAddRole}
            handleRemoveRole={ws.handleRemoveRole}
            handleSelectRoleOption={ws.handleSelectRoleOption}
            newRoleInput={ws.newRoleInput}
            setNewRoleInput={ws.setNewRoleInput}
            handleAddLocation={ws.handleAddLocation}
            handleRemoveLocation={ws.handleRemoveLocation}
            handleSelectLocationOption={ws.handleSelectLocationOption}
            newLocationInput={ws.newLocationInput}
            setNewLocationInput={ws.setNewLocationInput}
            handleToggleWorkMode={ws.handleToggleWorkMode}
          />
        )}

        {ws.activeTab === 'execution' && (
          <AgentExecutionTab
            isRunning={ws.isRunning}
            activeRun={ws.activeRun}
            runHistory={ws.runHistory}
            agentLogs={ws.agentLogs}
            jobsCount={ws.jobs.length}
            hasEverRun={ws.hasEverRun}
            handleTriggerAgent={ws.handleTriggerAgent}
            handleStopAgentRun={ws.handleStopAgentRun}
            fetchRunsAndLogs={ws.fetchRunsAndLogs}
            selectAgentRun={ws.selectAgentRun}
            setActiveTab={ws.setActiveTab}
          />
        )}
      </Navbar>

      <ApplicationDetailModal
        viewingApp={ws.viewingApp}
        setViewingApp={ws.setViewingApp}
        modalTab={ws.modalTab}
        setModalTab={ws.setModalTab}
        resumes={ws.resumes}
        profile={ws.profile}
        handleCopyResume={ws.handleCopyResume}
        copied={ws.copied}
        handleSubmitApplication={ws.handleSubmitApplication}
        handleUpdateApplication={ws.handleUpdateApplication}
      />
    </>
  );
}
