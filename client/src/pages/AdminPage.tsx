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
      <div className="text-center py-12 text-[#8a8880]">
        <div className="text-[36px] mb-[10px]">📋</div>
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
      <h2 className="text-[20px] font-bold mb-1">Data Uploads</h2>
      <p className="text-[13px] text-[#8a8880] mb-5">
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
    <div className="bg-white border border-[#e2e0d8] rounded-r-lg p-5 shadow-card">
      <h3 className="text-[15px] font-semibold mb-1">{title}</h3>
      <p className="text-[12px] text-[#5a5955] mb-4">{description}</p>

      <label className="inline-flex items-center justify-center px-4 py-[9px] rounded-lg text-[13px] font-medium bg-[#534AB7] text-white hover:bg-[#3C3489] transition-all cursor-pointer">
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
        <div className="mt-4 px-[14px] py-[10px] rounded-lg bg-[#E1F5EE] text-[#085041] text-[13px] border border-[rgba(15,110,86,0.2)]">
          Imported {state.count} record(s).
        </div>
      )}

      {state.error && (
        <div className="mt-4 px-[14px] py-[10px] rounded-lg bg-[#FCEBEB] text-[#791F1F] text-[13px] border border-[rgba(163,45,45,0.2)]">
          {state.error}
        </div>
      )}

      {state.logs.length > 0 && (
        <div className="mt-4 bg-[#1a1a18] text-[#a8e6cf] text-[11px] font-mono p-3 rounded-lg max-h-[220px] overflow-y-auto">
          {state.logs.map((line, index) => (
            <div key={`${title}-${index}`}>{line}</div>
          ))}
        </div>
      )}
    </div>
  );
}
