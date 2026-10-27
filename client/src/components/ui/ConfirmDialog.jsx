import { useState } from 'react';
import Modal from './Modal';
import Button from './Button';
import Textarea from './Textarea';

export default function ConfirmDialog({
  open,
  onClose,
  onConfirm,
  title = 'Confirm',
  message,
  confirmLabel = 'Confirm',
  confirmVariant = 'primary',
  withNote = false,
  notePlaceholder = 'Add a note...',
}) {
  const [note, setNote] = useState('');

  const handleConfirm = () => {
    onConfirm(withNote ? note : undefined);
    setNote('');
  };

  const handleClose = () => {
    setNote('');
    onClose();
  };

  return (
    <Modal open={open} onClose={handleClose} title={title} size="sm">
      {message && <p className="text-sm text-slate-600 mb-4">{message}</p>}
      {withNote && (
        <Textarea
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder={notePlaceholder}
          className="mb-4"
        />
      )}
      <div className="flex items-center justify-end gap-3">
        <Button variant="secondary" size="sm" onClick={handleClose}>
          Cancel
        </Button>
        <Button variant={confirmVariant} size="sm" onClick={handleConfirm}>
          {confirmLabel}
        </Button>
      </div>
    </Modal>
  );
}
