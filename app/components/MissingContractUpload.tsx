'use client';

import { useRef, useState } from 'react';
import { Icon } from './Icon';
import { uploadAttachment } from '../lib/uploads/client';
import { linkMissingTenantContract } from '../management/rooms/contract-action';

export function MissingContractUpload({ assignmentId, onLinked }: {
  assignmentId: string;
  onLinked: (id: string) => void;
}) {
  const [file, setFile] = useState<File>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const uploadedId = useRef<string | null>(null);

  async function save() {
    if (!file || busy) return;
    setBusy(true);
    setError('');
    try {
      const id = uploadedId.current ?? await uploadAttachment(file, 'contract');
      uploadedId.current = id;
      const problem = await linkMissingTenantContract(assignmentId, id);
      if (problem) setError(problem);
      else onLinked(id);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Contract upload failed. Try again.');
    } finally {
      setBusy(false);
    }
  }

  return <div className="room-contract-upload">
    <label className="access-review__upload">
      <Icon name="fileSearch" />
      <span>
        <strong>{file ? 'Change contract file' : 'Choose rental contract'}</strong>
        <small>{file ? file.name : 'PDF, JPEG or PNG · Up to 2 MB'}</small>
      </span>
      <input type="file" aria-label={file ? 'Change contract file' : 'Choose rental contract'} accept="application/pdf,image/jpeg,image/png" disabled={busy}
        onChange={event => {
          uploadedId.current = null;
          setFile(event.target.files?.[0]);
          setError('');
        }} />
    </label>
    {file && <button type="button" className="button button--primary" disabled={busy} onClick={() => void save()}>
      {busy ? 'Uploading…' : 'Upload contract'}
    </button>}
    {error && <p role="alert">{error}</p>}
  </div>;
}
