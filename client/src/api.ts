const API_BASE = (import.meta.env.VITE_API_BASE_URL || 'http://localhost:3001/api').replace(/\/$/, '');

function getHeaders() {
  const token = localStorage.getItem('hipo_token');
  return {
    'Content-Type': 'application/json',
    ...(token && { Authorization: `Bearer ${token}` }),
  };
}

async function handleRes(res: Response) {
  const isJson = res.headers.get('content-type')?.includes('application/json');
  const data = isJson ? await res.json() : null;
  if (!res.ok) {
    const err = data?.error || res.statusText || 'Unknown error';
    throw new Error(err);
  }
  return data;
}

export const api = {
  // ----- Admin Uploads -----
  async uploadEmployees(file: File) {
    const formData = new FormData();
    formData.append('file', file);
    const token = localStorage.getItem('hipo_token');
    const res = await fetch(`${API_BASE}/admin/upload-employees`, {
      method: 'POST',
      headers: { ...(token && { Authorization: `Bearer ${token}` }) },
      body: formData,
    });
    return handleRes(res);
  },

  async uploadAccess(file: File) {
    const formData = new FormData();
    formData.append('file', file);
    const token = localStorage.getItem('hipo_token');
    const res = await fetch(`${API_BASE}/admin/upload-access`, {
      method: 'POST',
      headers: { ...(token && { Authorization: `Bearer ${token}` }) },
      body: formData,
    });
    return handleRes(res);
  },

  // ----- Auth -----
  async sendOtp(email: string) {
    const res = await fetch(`${API_BASE}/auth/send-otp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email }),
    });
    return handleRes(res);
  },

  async verifyOtp(email: string, otp: string) {
    const res = await fetch(`${API_BASE}/auth/verify-otp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, otp }),
    });
    return handleRes(res); // returns { token, user }
  },

  async logout() {
    const res = await fetch(`${API_BASE}/auth/logout`, {
      method: 'POST',
      headers: getHeaders(),
    });
    localStorage.removeItem('hipo_token');
    return handleRes(res);
  },

  // ----- Employees -----
  async getEmployees() {
    const res = await fetch(`${API_BASE}/employees`, { headers: getHeaders() });
    return handleRes(res);
  },

  // ----- Ratings -----
  async getRatings() {
    const res = await fetch(`${API_BASE}/ratings`, { headers: getHeaders() });
    return handleRes(res);
  },

  async saveRating(data: { empId: string; act?: number; adapt?: number; align?: number; anticipate?: number }) {
    const res = await fetch(`${API_BASE}/ratings`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(data),
    });
    return handleRes(res);
  },

  async lockRating(empId: string) {
    const res = await fetch(`${API_BASE}/ratings/${empId}/lock`, {
      method: 'POST',
      headers: getHeaders(),
    });
    return handleRes(res);
  },

  // ----- Overrides -----
  async getOverrides() {
    const res = await fetch(`${API_BASE}/overrides`, { headers: getHeaders() });
    return handleRes(res);
  },

  async getAudit() {
    const res = await fetch(`${API_BASE}/audit`, { headers: getHeaders() });
    return handleRes(res);
  },

  async getWorkflowRecords() {
    const res = await fetch(`${API_BASE}/workflow/records`, { headers: getHeaders() });
    return handleRes(res);
  },

  async downloadWorkflowExport() {
    const res = await fetch(`${API_BASE}/workflow/export.csv`, { headers: getHeaders() });
    if (!res.ok) {
      const text = await res.text();
      throw new Error(text || res.statusText || 'Export failed');
    }
    return res.text();
  },

  async saveOverride(data: { empId: string; overrideType: string; decision: string; justification: string }) {
    const res = await fetch(`${API_BASE}/overrides`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(data),
    });
    return handleRes(res);
  },

  async downloadWorkflowExportXlsx() {
    const res = await fetch(`${API_BASE}/workflow/export.xlsx`, { headers: getHeaders() });
    if (!res.ok) {
      const text = await res.text();
      throw new Error(text || res.statusText || 'Export failed');
    }
    return res.blob();
  },

  async deleteOverride(id: number) {
    const res = await fetch(`${API_BASE}/overrides/${id}`, {
      method: 'DELETE',
      headers: getHeaders(),
    });
    return handleRes(res);
  },

  async saveSkipRanking(managerEmpId: string, rankings: Array<{ empId: string; rankPosition: number; note?: string }>) {
    const res = await fetch(`${API_BASE}/review-rankings/skip-manager`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify({ managerEmpId, rankings }),
    });
    return handleRes(res);
  },

  async saveSkipReviewScores(
    managerEmpId: string,
    scores: Array<{ empId: string; act: number; adapt: number; align: number; anticipate: number }>
  ) {
    const res = await fetch(`${API_BASE}/review-scores/skip-manager`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify({ managerEmpId, scores }),
    });
    return handleRes(res);
  },
};
