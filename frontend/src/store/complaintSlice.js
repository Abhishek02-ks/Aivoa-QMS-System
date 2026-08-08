import { createSlice, createAsyncThunk } from '@reduxjs/toolkit';
import axios from 'axios';

const BASE_URL = 'http://localhost:8000';

// ─── Thunks ───────────────────────────────────────────────
export const analyzeComplaint = createAsyncThunk(
  'complaints/analyze',
  async ({ rawText, currentForm, chatHistory }, { rejectWithValue }) => {
    try {
      const res = await axios.post(`${BASE_URL}/api/complaints/analyze`, {
        raw_text: rawText,
        current_form_data: currentForm || null,
        chat_history: chatHistory || [],
      });
      return res.data.data;
    } catch (err) {
      return rejectWithValue(err.response?.data?.detail || err.message);
    }
  }
);

export const uploadComplaintFile = createAsyncThunk(
  'complaints/upload',
  async ({ file, currentForm }, { rejectWithValue }) => {
    try {
      const formData = new FormData();
      formData.append('file', file);
      if (currentForm) {
        formData.append('current_form_data', JSON.stringify(currentForm));
      }
      const res = await axios.post(`${BASE_URL}/api/complaints/upload`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      return res.data.data;
    } catch (err) {
      return rejectWithValue(err.response?.data?.detail || err.message);
    }
  }
);

export const saveComplaint = createAsyncThunk(
  'complaints/save',
  async (formData, { rejectWithValue }) => {
    try {
      const res = await axios.post(`${BASE_URL}/api/complaints/save`, formData);
      return res.data;
    } catch (err) {
      return rejectWithValue(err.response?.data?.detail || err.message);
    }
  }
);

// ─── Helper: apply agent result to state ────────────────────
function applyAgentResult(state, result) {
  const fields = [
    'complaint_source', 'customer_name', 'product_name', 'product_strength_grade',
    'batch_number', 'manufacturing_date', 'expiry_date', 'quantity_affected', 'dosage_form',
    'complaint_type', 'complaint_date', 'detailed_complaint_description',
    'complaint_category', 'complaint_description_short',
    'severity', 'priority', 'next_action', 'initial_risk_assessment',
    'root_cause', 'capa'
  ];
  fields.forEach((f) => {
    if (result[f] !== undefined && result[f] !== '') {
      state.formData[f] = result[f];
    }
  });
  state.formData.is_duplicate = result.is_duplicate || false;
  state.isComplete = result.is_complete || false;
  state.missingFields = result.missing_fields || [];
}

// ─── Slice ────────────────────────────────────────────────
const complaintSlice = createSlice({
  name: 'complaints',
  initialState: {
    loading: false,
    uploading: false,
    saving: false,
    saved: false,
    error: null,
    isComplete: false,
    missingFields: [],
    // Chat history for display
    messages: [],
    // Flat form data
    formData: {
      complaint_source: '',
      customer_name: '',
      product_name: '',
      product_strength_grade: '',
      batch_number: '',
      manufacturing_date: '',
      expiry_date: '',
      quantity_affected: '',
      dosage_form: '',
      complaint_type: '',
      complaint_date: '',
      detailed_complaint_description: '',
      complaint_category: '',
      complaint_description_short: '',
      severity: '',
      priority: '',
      next_action: '',
      initial_risk_assessment: '',
      root_cause: '',
      capa: '',
      is_duplicate: false,
    },
  },
  reducers: {
    addUserMessage: (state, action) => {
      state.messages.push({ role: 'user', content: action.payload });
    },
    addAiMessage: (state, action) => {
      state.messages.push({ role: 'ai', content: action.payload });
    },
    addFileMessage: (state, action) => {
      state.messages.push({ role: 'file', filename: action.payload });
    },
    resetForm: (state) => {
      state.formData = complaintSlice.getInitialState().formData;
      state.messages = [];
      state.isComplete = false;
      state.missingFields = [];
      state.saved = false;
      state.error = null;
    },
    clearError: (state) => { state.error = null; },
    clearSaved: (state) => { state.saved = false; },
  },
  extraReducers: (builder) => {
    // analyze
    builder
      .addCase(analyzeComplaint.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(analyzeComplaint.fulfilled, (state, action) => {
        state.loading = false;
        applyAgentResult(state, action.payload);
      })
      .addCase(analyzeComplaint.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload || 'Agent failed. Check backend.';
        state.messages.push({ role: 'ai', content: `⚠️ Error: ${state.error}` });
      });

    // upload
    builder
      .addCase(uploadComplaintFile.pending, (state) => {
        state.uploading = true;
        state.error = null;
      })
      .addCase(uploadComplaintFile.fulfilled, (state, action) => {
        state.uploading = false;
        applyAgentResult(state, action.payload);
        state.messages.push({
          role: 'ai',
          content: 'PDF analysis complete. I\'ve successfully extracted the complaint details and populated the form on the left.',
        });
      })
      .addCase(uploadComplaintFile.rejected, (state, action) => {
        state.uploading = false;
        state.error = action.payload || 'File upload failed.';
        state.messages.push({ role: 'ai', content: `⚠️ Upload Error: ${state.error}` });
      });

    // save
    builder
      .addCase(saveComplaint.pending, (state) => { state.saving = true; state.saved = false; })
      .addCase(saveComplaint.fulfilled, (state) => { state.saving = false; state.saved = true; })
      .addCase(saveComplaint.rejected, (state, action) => {
        state.saving = false;
        state.error = action.payload || 'Save failed.';
      });
  },
});

export const { addUserMessage, addAiMessage, addFileMessage, resetForm, clearError, clearSaved } =
  complaintSlice.actions;
export default complaintSlice.reducer;