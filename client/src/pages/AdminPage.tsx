import React, { useState } from 'react';
import { api } from '../api';
import { useStore } from '../store';

interface UploadState {
  busy: boolean;
  count: number | null;
  logs: string[];
  error: string | null;
}

const emptyUploadState = (): UploadState => ({
  busy: false,
  count: null,
  logs: [],
  error: null,
});

export default function AdminPage() {
  const { currentUser, showToast } = useStore();
  const [employeeUpload, setEmployeeUpload] = useState<UploadState>(emptyUploadState);
  const [accessUpload, setAccessUpload] = useState<UploadState>(emptyUploadState);

  if (!currentUser || (!currentUser.isBuhr && !currentUser.isBuHead)) {
    return (
      <div className="text-center py-12 text-[var(--text3)]">
        <div className="text-[32px] font-semibold mb-[10px] text-[var(--text2)]">Admin</div>
        <p>This page is only available to BUHR and BU Head users.</p>
      </div>
    );
  }

  const uploadFile = async (
    file: File | undefined,
    setState: React.Dispatch<React.SetStateAction<UploadState>>,
    uploader: (input: File) => Promise<any>,
    successMessage: string
  ) => {
    if (!file) return;

    setState({
      busy: true,
      count: null,
      logs: [],
      error: null,
    });

    try {
      const result = await uploader(file);
      setState({
        busy: false,
        count: result.count ?? null,
        logs: result.logs ?? [],
        error: null,
      });
      showToast(successMessage);
    } catch (err: any) {
      const message = err.message || 'Upload failed';
      setState({
        busy: false,
        count: null,
        logs: [],
        error: message,
      });
      showToast(message, 'warn');
    }
  };

  return (
    <div>
      <h2 className="text-[24px] font-semibold tracking-[-0.02em] mb-1 text-[var(--text)]">Data Uploads</h2>
      <p className="text-[13px] text-[var(--text3)] mb-5">
        Signed-in admins can upload the employee master and access configuration from here.
      </p>

      <div className="grid gap-4 md:grid-cols-2">
        <UploadCard
          title="Employee Master"
          description="Refresh the employee roster used for scoring and dashboards."
          buttonLabel="Upload Employee File"
          state={employeeUpload}
          onFileSelect={(file) =>
            uploadFile(file, setEmployeeUpload, api.uploadEmployees, 'Employee master uploaded successfully.')
          }
        />
        <UploadCard
          title="Access Config"
          description="Refresh the role and scope mapping used for sign-in and permissions."
          buttonLabel="Upload Access File"
          state={accessUpload}
          onFileSelect={(file) =>
            uploadFile(file, setAccessUpload, api.uploadAccess, 'Access config uploaded successfully.')
          }
        />
      </div>
    </div>
  );
}

function UploadCard({
  title,
  description,
  buttonLabel,
  state,
  onFileSelect,
}: {
  title: string;
  description: string;
  buttonLabel: string;
  state: UploadState;
  onFileSelect: (file: File | undefined) => void;
}) {
  return (
    <div className="bg-white border border-[var(--border)] rounded-[20px] p-6 shadow-card">
      <h3 className="text-[16px] font-semibold mb-1 text-[var(--text)]">{title}</h3>
      <p className="text-[12px] text-[var(--text2)] mb-4">{description}</p>

      <label className="inline-flex items-center justify-center px-4 py-[10px] rounded-[14px] text-[13px] font-medium bg-[var(--blue)] text-white hover:bg-[var(--blue-t)] transition-all cursor-pointer">
        {state.busy ? 'Uploading...' : buttonLabel}
        <input
          type="file"
          accept=".xlsx,.xls"
          disabled={state.busy}
          onChange={(event) => {
            onFileSelect(event.target.files?.[0]);
            event.currentTarget.value = '';
          }}
          className="hidden"
        />
      </label>

      {state.count !== null && (
        <div className="mt-4 px-[14px] py-[10px] rounded-[14px] bg-[var(--green-l)] text-[var(--teal-t)] text-[13px] border border-[rgba(15,118,110,0.18)]">
          Imported {state.count} record(s).
        </div>
      )}

      {state.error && (
        <div className="mt-4 px-[14px] py-[10px] rounded-[14px] bg-[var(--red-l)] text-[var(--red-t)] text-[13px] border border-[rgba(194,65,65,0.18)]">
          {state.error}
        </div>
      )}

      {state.logs.length > 0 && (
        <div className="mt-4 bg-[#0f172a] text-[#dbeafe] text-[11px] font-mono p-3 rounded-[14px] max-h-[220px] overflow-y-auto">
          {state.logs.map((line, index) => (
            <div key={`${title}-${index}`}>{line}</div>
          ))}
        </div>
      )}
    </div>
  );
}
