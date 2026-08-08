import React, { useState, useRef, useEffect } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import {
  analyzeComplaint,
  uploadComplaintFile,
  saveComplaint,
  addUserMessage,
  addAiMessage,
  addFileMessage,
  resetForm,
  clearSaved,
} from './store/complaintSlice';

// ─── Small helper components ────────────────────────────────

function FormField({ label, value, placeholder = 'Awaiting AI extraction...', wide = false }) {
  return (
    <div className={wide ? 'col-span-2' : ''}>
      <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wider mb-1.5">
        {label}
      </label>
      <input
        type="text"
        readOnly
        value={value || ''}
        placeholder={placeholder}
        className="w-full bg-white border border-slate-200 rounded-lg px-3 py-2.5 text-sm text-slate-800 focus:outline-none placeholder:text-slate-300"
      />
    </div>
  );
}

function FormTextArea({ label, value }) {
  return (
    <div className="col-span-2">
      <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wider mb-1.5">
        {label}
      </label>
      <textarea
        readOnly
        rows={3}
        value={value || ''}
        placeholder="Awaiting AI extraction..."
        className="w-full bg-white border border-slate-200 rounded-lg px-3 py-2.5 text-sm text-slate-800 resize-none focus:outline-none placeholder:text-slate-300"
      />
    </div>
  );
}

function SectionHeader({ number, title }) {
  return (
    <div className="flex items-center gap-3 mb-4">
      <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">{number}.</span>
      <span className="text-[10px] font-bold text-indigo-600 uppercase tracking-widest">{title}</span>
      <div className="flex-1 h-px bg-slate-100" />
    </div>
  );
}

// ─── Main App ────────────────────────────────────────────────
export default function App() {
  const dispatch = useDispatch();
  const { loading, uploading, saving, saved, error, formData, messages, isComplete, missingFields } =
    useSelector((state) => state.complaints);

  const [inputText, setInputText] = useState('');
  const [isDragging, setIsDragging] = useState(false);
  const [saveToast, setSaveToast] = useState(false);
  const fileInputRef = useRef(null);
  const chatEndRef = useRef(null);
  const messagesContainerRef = useRef(null);

  // Auto-scroll chat to bottom
  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, loading, uploading]);

  // Show save toast
  useEffect(() => {
    if (saved) {
      setSaveToast(true);
      setTimeout(() => { setSaveToast(false); dispatch(clearSaved()); }, 3000);
    }
  }, [saved, dispatch]);

  // ── Current form as object for sending back to agent ──
  const currentFormSnapshot = { ...formData };

  // ── Chat history for agent context ──
  const chatHistoryForAgent = messages.filter(m => m.role === 'user' || m.role === 'ai').map(m => ({
    role: m.role === 'ai' ? 'assistant' : 'user',
    content: m.content,
  }));

  // ── Send text message ──
  const handleSend = () => {
    const text = inputText.trim();
    if (!text || loading || uploading) return;

    dispatch(addUserMessage(text));
    dispatch(analyzeComplaint({
      rawText: text,
      currentForm: currentFormSnapshot,
      chatHistory: chatHistoryForAgent,
    })).then((action) => {
      if (analyzeComplaint.fulfilled.match(action)) {
        dispatch(addAiMessage(generateAiReply(action.payload, text)));
      }
    });
    setInputText('');
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  // ── File Upload ──
  const handleFile = (file) => {
    if (!file) return;
    dispatch(addFileMessage(file.name));
    dispatch(uploadComplaintFile({ file, currentForm: currentFormSnapshot }));
  };

  const handleFileInputChange = (e) => {
    const file = e.target.files?.[0];
    if (file) handleFile(file);
    e.target.value = '';
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) handleFile(file);
  };

  // ── Save to DB ──
  const handleSaveToDb = () => {
    dispatch(saveComplaint(formData));
  };

  // ── Reset ──
  const handleReset = () => dispatch(resetForm());

  // ── Severity color ──
  const severityColor = {
    Critical: 'text-red-600 bg-red-50 border-red-200',
    Major: 'text-amber-600 bg-amber-50 border-amber-200',
    Minor: 'text-emerald-600 bg-emerald-50 border-emerald-200',
  }[formData.severity] || 'text-slate-500 bg-slate-50 border-slate-200';

  const isFormFilled = !!(formData.customer_name || formData.product_name || formData.batch_number);

  return (
    <div className="min-h-screen bg-[#F8F9FB] flex flex-col font-inter">

      {/* ── Toast ── */}
      {saveToast && (
        <div className="fixed top-5 right-5 z-50 bg-emerald-600 text-white px-5 py-3 rounded-xl shadow-lg text-sm font-semibold flex items-center gap-2">
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
          </svg>
          Complaint committed to QMS Ledger!
        </div>
      )}

      {/* ── Main Split Layout ── */}
      <main className="flex-1 grid grid-cols-1 lg:grid-cols-[1fr_400px] h-screen">

        {/* ══════════════════════════════════════════════════════
            LEFT PANEL – Log Customer Complaint Form
        ══════════════════════════════════════════════════════ */}
        <section className="overflow-y-auto p-8">
          <div className="max-w-3xl mx-auto">
            {/* Form Header */}
            <div className="mb-6 flex justify-between items-start">
              <div>
                <h2 className="text-2xl font-bold text-slate-900">Log Customer Complaint</h2>
                <p className="text-sm text-slate-500 mt-0.5">API &amp; FDF Quality Assurance Module</p>
              </div>
              <div className="flex items-center gap-3">
                {formData.is_duplicate && (
                  <span className="px-3 py-1 bg-red-100 text-red-700 text-xs font-bold rounded-full border border-red-200 animate-pulse">
                    ⚠️ Duplicate Batch
                  </span>
                )}
                <span className={`px-3 py-1.5 text-xs font-semibold rounded-full border flex items-center gap-1.5 ${isFormFilled
                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                  : 'bg-amber-50 text-amber-700 border-amber-200'
                  }`}>
                  <span className={`w-1.5 h-1.5 rounded-full ${isFormFilled ? 'bg-emerald-500' : 'bg-amber-400'}`} />
                  {isFormFilled ? 'Ready to Commit' : 'Pending Triage'}
                </span>
              </div>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
              <div className="p-6 space-y-7">

                {/* ── Section 1: Origin & Customer Details ── */}
                <div>
                  <SectionHeader number="1" title="Origin & Customer Details" />
                  <div className="grid grid-cols-2 gap-4">
                    <FormField label="Complaint Source" value={formData.complaint_source} />
                    <FormField label="Customer Name" value={formData.customer_name} />
                  </div>
                </div>

                {/* ── Section 2: Product & Batch Identification ── */}
                <div>
                  <SectionHeader number="2" title="Product & Batch Identification" />
                  <div className="grid grid-cols-2 gap-4">
                    <FormField label="Product Name" value={formData.product_name} />
                    <FormField label="Product Strength / Grade" value={formData.product_strength_grade} />
                    <FormField label="Batch / Lot Number" value={formData.batch_number} />
                    <FormField label="Affected Quantity" value={formData.quantity_affected} />
                    <FormField label="Manufacturing Date" value={formData.manufacturing_date} />
                    <FormField label="Expiry Date" value={formData.expiry_date} />
                    <FormField label="Dosage Form" value={formData.dosage_form} placeholder="API or FDF" />
                    <FormField label="Complaint Date" value={formData.complaint_date} />
                  </div>
                </div>

                {/* ── Section 3: Complaint Details ── */}
                <div>
                  <SectionHeader number="3" title="Complaint Details" />
                  <div className="grid grid-cols-2 gap-4">
                    <FormField label="Complaint Type" value={formData.complaint_type} />
                    <FormField label="Dosage Form (API/FDF)" value={formData.dosage_form} placeholder="API or FDF" />
                    <FormTextArea label="Detailed Complaint Description" value={formData.detailed_complaint_description} />
                  </div>
                </div>

                {/* ── Section 4: Defect Analysis ── */}
                <div>
                  <SectionHeader number="4" title="Defect Analysis" />
                  <div className="grid grid-cols-2 gap-4">
                    <FormField label="Complaint Category" value={formData.complaint_category} wide />
                    <FormTextArea label="Complaint Description" value={formData.complaint_description_short} />
                  </div>
                </div>

                {/* ── AI Copilot Risk Assessment ── */}
                <div className="bg-indigo-50 rounded-xl border border-indigo-100 p-5">
                  <div className="flex items-center gap-2 mb-4">
                    <div className="w-5 h-5 bg-indigo-600 rounded flex items-center justify-center">
                      <svg className="w-3 h-3 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
                      </svg>
                    </div>
                    <h3 className="text-sm font-bold text-indigo-900">AI Copilot Risk Assessment</h3>
                  </div>

                  <div className="grid grid-cols-2 gap-4 mb-4">
                    <div>
                      <label className="block text-[10px] font-bold text-indigo-500 uppercase tracking-wider mb-1.5">Severity (Suggested)</label>
                      <div className={`rounded-lg border px-3 py-2.5 text-sm font-semibold ${severityColor}`}>
                        {formData.severity || 'Awaiting AI evaluation...'}
                        {formData.priority && <span className="ml-2 text-xs font-normal opacity-70">· {formData.priority} Priority</span>}
                      </div>
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold text-indigo-500 uppercase tracking-wider mb-1.5">Suggested Next Action</label>
                      <div className="bg-white rounded-lg border border-indigo-100 px-3 py-2.5 text-sm text-slate-700">
                        {formData.next_action || 'Awaiting AI evaluation...'}
                      </div>
                    </div>
                  </div>

                  <div className="mb-4">
                    <label className="block text-[10px] font-bold text-indigo-500 uppercase tracking-wider mb-1.5">Initial Risk Assessment</label>
                    <div className="bg-white rounded-lg border border-indigo-100 px-3 py-2.5 text-sm text-slate-700 min-h-[52px]">
                      {formData.initial_risk_assessment || 'Awaiting AI evaluation...'}
                    </div>
                  </div>

                  {(formData.root_cause || formData.capa) && (
                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <label className="block text-[10px] font-bold text-indigo-500 uppercase tracking-wider mb-1.5">Root Cause (RCA)</label>
                        <div className="bg-white rounded-lg border border-indigo-100 px-3 py-2.5 text-xs text-slate-700 min-h-[52px]">
                          {formData.root_cause}
                        </div>
                      </div>
                      <div>
                        <label className="block text-[10px] font-bold text-indigo-500 uppercase tracking-wider mb-1.5">CAPA Recommendation</label>
                        <div className="bg-white rounded-lg border border-indigo-100 px-3 py-2.5 text-xs text-slate-700 min-h-[52px]">
                          {formData.capa}
                        </div>
                      </div>
                    </div>
                  )}
                </div>

                {/* Completeness indicator */}
                {missingFields.length > 0 && !isComplete && (
                  <div className="flex items-center gap-2 p-3 bg-amber-50 border border-amber-200 rounded-lg text-xs text-amber-700">
                    <span>⚠️</span>
                    <span><strong>Missing fields:</strong> {missingFields.join(', ')}</span>
                  </div>
                )}
                {isComplete && (
                  <div className="flex items-center gap-2 p-3 bg-emerald-50 border border-emerald-200 rounded-lg text-xs text-emerald-700">
                    <span>✓</span>
                    <span><strong>Complaint data is complete</strong> and ready for QMS submission.</span>
                  </div>
                )}
              </div>

              {/* ── Action Buttons ── */}
              <div className="border-t border-slate-100 px-6 py-4 bg-slate-50 flex items-center justify-between gap-3">
                <button
                  onClick={handleReset}
                  className="flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-slate-600 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition"
                >
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
                  </svg>
                  Reset Form
                </button>
                <button
                  onClick={handleSaveToDb}
                  disabled={!isFormFilled || saving}
                  className={`flex items-center gap-2 px-6 py-2.5 text-sm font-semibold rounded-lg transition shadow-sm ${isFormFilled
                    ? 'bg-indigo-600 hover:bg-indigo-700 text-white'
                    : 'bg-slate-200 text-slate-400 cursor-not-allowed'
                    }`}
                >
                  {saving ? (
                    <svg className="w-4 h-4 animate-spin" fill="none" viewBox="0 0 24 24">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                    </svg>
                  ) : (
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4M7.835 4.697a3.42 3.42 0 001.946-.806 3.42 3.42 0 014.438 0 3.42 3.42 0 001.946.806 3.42 3.42 0 013.138 3.138 3.42 3.42 0 00.806 1.946 3.42 3.42 0 010 4.438 3.42 3.42 0 00-.806 1.946 3.42 3.42 0 01-3.138 3.138 3.42 3.42 0 00-1.946.806 3.42 3.42 0 01-4.438 0 3.42 3.42 0 00-1.946-.806 3.42 3.42 0 01-3.138-3.138 3.42 3.42 0 00-.806-1.946 3.42 3.42 0 010-4.438 3.42 3.42 0 00.806-1.946 3.42 3.42 0 013.138-3.138z" />
                    </svg>
                  )}
                  {saving ? 'Committing...' : 'Commit to QMS Ledger'}
                </button>
              </div>
            </div>
          </div>
        </section>

        {/* ══════════════════════════════════════════════════════
            RIGHT PANEL – AIVOA Copilot Chat
        ══════════════════════════════════════════════════════ */}
        <aside className="bg-white border-l border-slate-200 flex flex-col h-full">

          {/* Copilot Header */}
          <div className="px-5 py-4 border-b border-slate-100">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="relative">
                  <div className="w-8 h-8 bg-indigo-100 rounded-lg flex items-center justify-center">
                    <svg className="w-4 h-4 text-indigo-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9.75 17L9 20l-1 1h8l-1-1-.75-3M3 13h18M5 17H3a2 2 0 01-2-2V5a2 2 0 012-2h16a2 2 0 012 2v10a2 2 0 01-2 2h-2" />
                    </svg>
                  </div>
                  <span className={`absolute -top-0.5 -right-0.5 w-2.5 h-2.5 rounded-full border-2 border-white ${loading || uploading ? 'bg-amber-400 animate-pulse' : 'bg-emerald-400'}`} />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">AIVOA Copilot</h3>
                  <p className="text-[10px] text-slate-400">Drop complaint files or paste text below.</p>
                </div>
              </div>
              <span className="text-[10px] bg-indigo-100 text-indigo-700 px-2 py-0.5 rounded font-bold tracking-wide">BETA</span>
            </div>
          </div>

          {/* Messages Area */}
          <div
            ref={messagesContainerRef}
            className="flex-1 overflow-y-auto px-4 py-4 space-y-3"
          >
            {messages.length === 0 && (
              <div className="text-center py-8 px-4">
                <div className="w-12 h-12 bg-indigo-50 rounded-2xl flex items-center justify-center mx-auto mb-3">
                  <svg className="w-6 h-6 text-indigo-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z" />
                  </svg>
                </div>
                <p className="text-sm font-semibold text-slate-700 mb-1">Ready to process complaints</p>
                <p className="text-xs text-slate-400 leading-relaxed">
                  Paste a complaint prompt, or upload a PDF/email. I'll extract the details and populate the form automatically.
                </p>
                {/* Quick sample buttons */}
                <div className="mt-4 space-y-2">
                  <button
                    onClick={() => setInputText("Apollo Pharmacy reported discolored capsules in Amoxicillin Capsules 500 mg. Batch number AMX240602. Manufacturing date March 2026. Expiry date February 2028. Please log this complaint.")}
                    className="w-full text-left px-3 py-2 bg-slate-50 hover:bg-indigo-50 hover:border-indigo-200 border border-slate-200 rounded-lg text-xs text-slate-600 transition"
                  >
                    📋 Sample: Amoxicillin capsule discoloration
                  </button>
                  <button
                    onClick={() => setInputText("Zenith Life Sciences reported foreign particulate matter in Metformin Hydrochloride API. Grade IP/BP. Batch MFH260712A. 25 kg in 1 HDPE drum. Manufacturing date 25 June 2026.")}
                    className="w-full text-left px-3 py-2 bg-slate-50 hover:bg-indigo-50 hover:border-indigo-200 border border-slate-200 rounded-lg text-xs text-slate-600 transition"
                  >
                    🧪 Sample: Metformin API contamination
                  </button>
                </div>
              </div>
            )}

            {messages.map((msg, idx) => {
              if (msg.role === 'file') {
                return (
                  <div key={idx} className="flex justify-end">
                    <div className="max-w-[85%] bg-indigo-600 text-white rounded-2xl rounded-tr-sm px-4 py-2.5">
                      <div className="flex items-center gap-2">
                        <div className="w-6 h-6 bg-white/20 rounded flex items-center justify-center flex-shrink-0">
                          <svg className="w-3 h-3 text-white" fill="currentColor" viewBox="0 0 20 20">
                            <path fillRule="evenodd" d="M4 4a2 2 0 012-2h4.586A2 2 0 0112 2.586L15.414 6A2 2 0 0116 7.414V16a2 2 0 01-2 2H6a2 2 0 01-2-2V4z" clipRule="evenodd" />
                          </svg>
                        </div>
                        <div>
                          <p className="text-xs font-semibold truncate max-w-[160px]">{msg.filename}</p>
                          <p className="text-[10px] text-white/60">PDF Document</p>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              }

              if (msg.role === 'user') {
                return (
                  <div key={idx} className="flex justify-end">
                    <div className="max-w-[85%] bg-indigo-600 text-white px-4 py-2.5 rounded-2xl rounded-tr-sm text-sm leading-relaxed">
                      {msg.content}
                    </div>
                  </div>
                );
              }

              return (
                <div key={idx} className="flex items-start gap-2.5">
                  <div className="w-7 h-7 bg-indigo-100 rounded-full flex items-center justify-center flex-shrink-0 mt-0.5">
                    <span className="text-indigo-600 text-[10px] font-bold">AI</span>
                  </div>
                  <div className="max-w-[85%] bg-slate-50 border border-slate-100 px-4 py-2.5 rounded-2xl rounded-tl-sm text-sm text-slate-700 leading-relaxed">
                    {msg.content}
                  </div>
                </div>
              );
            })}

            {/* Loading dots */}
            {(loading || uploading) && (
              <div className="flex items-start gap-2.5">
                <div className="w-7 h-7 bg-indigo-100 rounded-full flex items-center justify-center flex-shrink-0">
                  <span className="text-indigo-600 text-[10px] font-bold">AI</span>
                </div>
                <div className="bg-slate-50 border border-slate-100 px-4 py-3 rounded-2xl rounded-tl-sm">
                  {uploading ? (
                    <div className="min-w-[160px]">
                      <p className="text-xs text-slate-500 mb-1.5">Extracting tabular data via OCR...</p>
                      <div className="w-full h-1.5 bg-slate-200 rounded-full overflow-hidden">
                        <div className="h-full bg-indigo-500 rounded-full animate-pulse w-3/5" />
                      </div>
                    </div>
                  ) : (
                    <div className="flex gap-1">
                      <span className="w-2 h-2 bg-indigo-400 rounded-full animate-bounce" style={{ animationDelay: '0ms' }} />
                      <span className="w-2 h-2 bg-indigo-400 rounded-full animate-bounce" style={{ animationDelay: '150ms' }} />
                      <span className="w-2 h-2 bg-indigo-400 rounded-full animate-bounce" style={{ animationDelay: '300ms' }} />
                    </div>
                  )}
                </div>
              </div>
            )}

            <div ref={chatEndRef} />
          </div>

          {/* Drag & Drop Upload Zone */}
          <div
            className={`mx-4 mb-3 border-2 border-dashed rounded-xl p-3 text-center transition cursor-pointer ${isDragging
              ? 'border-indigo-400 bg-indigo-50'
              : 'border-slate-200 hover:border-indigo-300 hover:bg-slate-50'
              }`}
            onDragOver={(e) => { e.preventDefault(); setIsDragging(true); }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={handleDrop}
            onClick={() => fileInputRef.current?.click()}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept=".pdf,.docx,.txt,.eml"
              className="hidden"
              onChange={handleFileInputChange}
            />
            <svg className="w-5 h-5 text-slate-400 mx-auto mb-1" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12" />
            </svg>
            <p className="text-xs font-semibold text-slate-600">Drag & drop complaint document here</p>
            <p className="text-[10px] text-slate-400 mt-0.5">or click to browse · PDF, DOCX, TXT, EML · Max 10MB</p>
          </div>

          {/* Chat Input */}
          <div className="px-4 pb-4">
            <div className="flex items-end gap-2 bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5 focus-within:border-indigo-300 focus-within:ring-2 focus-within:ring-indigo-100 transition">
              <button
                onClick={() => fileInputRef.current?.click()}
                className="text-slate-400 hover:text-indigo-500 transition flex-shrink-0 pb-0.5"
                title="Attach file"
              >
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15.172 7l-6.586 6.586a2 2 0 102.828 2.828l6.414-6.586a4 4 0 00-5.656-5.656l-6.415 6.585a6 6 0 108.486 8.486L20.5 13" />
                </svg>
              </button>
              <textarea
                rows={1}
                value={inputText}
                onChange={(e) => setInputText(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder="Type a message or paste a complaint..."
                className="flex-1 bg-transparent text-sm text-slate-800 placeholder:text-slate-400 resize-none focus:outline-none max-h-28 overflow-y-auto"
                style={{ lineHeight: '1.5' }}
              />
              <button
                onClick={handleSend}
                disabled={!inputText.trim() || loading || uploading}
                className={`flex-shrink-0 w-8 h-8 rounded-lg flex items-center justify-center transition ${inputText.trim() && !loading && !uploading
                  ? 'bg-indigo-600 hover:bg-indigo-700 text-white'
                  : 'bg-slate-200 text-slate-400 cursor-not-allowed'
                  }`}
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 19l9 2-9-18-9 18 9-2zm0 0v-8" />
                </svg>
              </button>
            </div>
            <p className="text-center text-[10px] text-slate-300 mt-2 tracking-widest uppercase">Powered by LangGraph</p>
          </div>
        </aside>
      </main>
    </div>
  );
}

// ── Generate contextual AI reply text ────────────────────────
function generateAiReply(result, userText) {
  const product = result.product_name;
  const batch = result.batch_number;
  const severity = result.severity;
  const isEdit = /sorry|correction|actually|update|change|batch is|quantity is/i.test(userText);

  if (isEdit) {
    const updates = [];
    if (/batch/i.test(userText) && batch) updates.push(`Batch / Lot Number to "${batch}"`);
    if (/quantity|capsules|kg|drum/i.test(userText)) updates.push(`Affected Quantity to "${result.quantity_affected}"`);
    if (updates.length > 0) {
      return `Got it. I've updated the ${updates.join(' and ')} in the form accordingly.`;
    }
    return `Updated. The complaint form has been revised with your corrections.`;
  }

  if (product && batch) {
    return `Complaint parsed successfully. I've extracted the details for ${product} (Batch: ${batch}), mapped the batch information, and generated an initial risk assessment${severity ? ` — Severity: ${severity}` : ''}.`;
  }

  return `Complaint processed. I've extracted the available details and populated the form. Please review and use the chat to correct or add any missing information.`;
}