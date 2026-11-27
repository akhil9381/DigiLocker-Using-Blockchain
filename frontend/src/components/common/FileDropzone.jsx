import { useRef, useState } from 'react';
import { FileText, UploadCloud, X } from 'lucide-react';
import { ALLOWED_DOCUMENT_TYPES, MAX_DOCUMENT_SIZE_BYTES } from '../../utils/constants';
import { formatFileSize } from '../../utils/formatters';

export function FileDropzone({ file, onFileSelect, error: externalError }) {
  const inputRef = useRef(null);
  const [dragging, setDragging] = useState(false);
  const [localError, setLocalError] = useState(null);

  function validateAndPick(candidate) {
    setLocalError(null);
    if (!candidate) return;

    if (!ALLOWED_DOCUMENT_TYPES.includes(candidate.type)) {
      setLocalError(
        `Unsupported file type (${candidate.type || 'unknown'}). Allowed: PDF, PNG, JPEG, WEBP, TXT, JSON.`
      );
      return;
    }

    if (candidate.size === 0) {
      setLocalError('Selected file is empty.');
      return;
    }

    if (candidate.size > MAX_DOCUMENT_SIZE_BYTES) {
      setLocalError('File exceeds the 10 MB upload limit.');
      return;
    }

    onFileSelect(candidate);
  }

  function handleDrop(e) {
    e.preventDefault();
    setDragging(false);
    const dropped = e.dataTransfer?.files?.[0];
    validateAndPick(dropped);
  }

  const displayError = localError || externalError;

  return (
    <div className="space-y-2">
      {file ? (
        <div className="flex items-center justify-between rounded-xl border border-indigo-200 bg-indigo-50/50 p-3">
          <div className="flex items-center gap-3 overflow-hidden">
            <FileText className="h-5 w-5 shrink-0 text-indigo-600" />
            <div className="min-w-0">
              <p className="truncate text-sm font-medium text-slate-900">{file.name}</p>
              <p className="text-xs text-slate-500">
                {formatFileSize(file.size)} · {file.type}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              setLocalError(null);
              onFileSelect(null);
              if (inputRef.current) inputRef.current.value = '';
            }}
            className="rounded-lg p-1 text-slate-400 hover:bg-white hover:text-slate-700"
            aria-label="Remove file"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      ) : (
        <div
          onClick={() => inputRef.current?.click()}
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={handleDrop}
          className={`flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed px-4 py-7 text-center transition ${
            dragging
              ? 'border-indigo-500 bg-indigo-50'
              : 'border-slate-300 bg-slate-50/70 hover:border-indigo-400 hover:bg-slate-50'
          }`}
        >
          <UploadCloud className="h-8 w-8 text-indigo-500" />
          <p className="mt-2 text-sm font-medium text-slate-800">
            Click to select or drag and drop a file
          </p>
          <p className="mt-1 text-xs text-slate-500">
            PDF, PNG, JPEG, WEBP, TXT, or JSON · Max 10 MB · Encrypted with AES-256-GCM before IPFS
          </p>
          <input
            ref={inputRef}
            type="file"
            accept={ALLOWED_DOCUMENT_TYPES.join(',')}
            onChange={(e) => validateAndPick(e.target.files?.[0])}
            className="hidden"
          />
        </div>
      )}

      {displayError && <p className="text-xs text-rose-600">{displayError}</p>}
    </div>
  );
}
