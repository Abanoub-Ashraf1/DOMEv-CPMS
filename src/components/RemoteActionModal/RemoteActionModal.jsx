import { useEffect, useState } from 'react';
import {
  startTransaction,
  stopTransaction,
  resetCharger,
  unlockConnector,
  changeAvailability,
  triggerDiagnostics,
} from '../../api/chargers/chargersApi.js';
import { useToast } from '../../context/ToastContext/ToastContext.jsx';
import Modal from '../Modal/Modal.jsx';
import Spinner from '../Spinner/Spinner.jsx';

const DEFAULT_ID_TAG = 'OPERATOR-01';

/**
 * Reusable Confirmation Modal for OCPP Remote Control Commands:
 *  - action: { type: 'start' | 'stop' | 'reset' | 'unlock' | 'availability' | 'diagnostics', station, connector? } | null
 */
export default function RemoteActionModal({ action, onClose, onSuccess }) {
  const toast = useToast();
  const [idTag, setIdTag] = useState(DEFAULT_ID_TAG);
  const [resetType, setResetType] = useState('Soft');
  const [availabilityType, setAvailabilityType] = useState('Inoperative');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (action) {
      setIdTag(DEFAULT_ID_TAG);
      setResetType('Soft');
      setAvailabilityType(
        action.station?.availability === 'Inoperative' ? 'Operative' : 'Inoperative'
      );
    }
  }, [action]);

  const handleClose = () => {
    if (!busy) onClose();
  };

  async function handleConfirm() {
    if (!action) return;
    const { type, station, connector } = action;
    const connectorId = connector?.id ?? 1;
    setBusy(true);
    try {
      if (type === 'start') {
        const res = await startTransaction(station.id, {
          connectorId,
          idTag: idTag.trim() || DEFAULT_ID_TAG,
        });
        toast.success(
          `RemoteStartTransaction accepted on ${station.id} (Connector #${connectorId}) — Session ${res.transactionId} started.`
        );
      } else if (type === 'stop') {
        const txId = connector?.transactionId;
        await stopTransaction(station.id, { transactionId: txId });
        toast.success(
          `RemoteStopTransaction accepted on ${station.id} — Session ${txId} finalized and billed.`
        );
      } else if (type === 'reset') {
        await resetCharger(station.id, { type: resetType });
        toast.success(
          `${resetType} Reset accepted by ${station.id} — Faults cleared and connectors returned to Available.`
        );
      } else if (type === 'unlock') {
        await unlockConnector(station.id, { connectorId });
        toast.success(
          `UnlockConnector accepted on ${station.id} (Connector #${connectorId}).`
        );
      } else if (type === 'availability') {
        await changeAvailability(station.id, { type: availabilityType });
        toast.success(
          `ChangeAvailability (${availabilityType}) applied to ${station.id}.`
        );
      } else if (type === 'diagnostics') {
        const res = await triggerDiagnostics(station.id);
        toast.success(
          `GetDiagnostics accepted by ${station.id} — Uploading archive ${res.fileName}.`
        );
      }
      onSuccess?.();
    } catch (err) {
      toast.error(err.message || 'Remote OCPP command failed.');
    } finally {
      setBusy(false);
      onClose();
    }
  }

  const type = action?.type;
  const station = action?.station;
  const connector = action?.connector;

  const titles = {
    start: `Start Session on ${station?.id}?`,
    stop: `Stop Session on ${station?.id}?`,
    reset: `Reset Charge Point ${station?.id}?`,
    unlock: `Unlock Connector #${connector?.id ?? 1} on ${station?.id}?`,
    availability: `Change Availability for ${station?.id}?`,
    diagnostics: `Collect Remote Diagnostics from ${station?.id}?`,
  };

  const confirmLabels = {
    start: 'Confirm Start',
    stop: 'Confirm Stop',
    reset: 'Confirm Reset',
    unlock: 'Unlock Connector',
    availability: `Set ${availabilityType}`,
    diagnostics: 'Trigger Diagnostics',
  };

  const confirmVariants = {
    start: 'btn--success',
    stop: 'btn--danger',
    reset: 'btn--warning',
    unlock: 'btn--primary',
    availability: 'btn--primary',
    diagnostics: 'btn--primary',
  };

  const handshakeCommands = {
    start: 'RemoteStartTransaction',
    stop: 'RemoteStopTransaction',
    reset: `${resetType}Reset`,
    unlock: 'UnlockConnector',
    availability: 'ChangeAvailability',
    diagnostics: 'GetDiagnostics',
  };

  return (
    <Modal
      open={Boolean(action)}
      busy={busy}
      onClose={handleClose}
      title={titles[type] ?? ''}
      footer={
        <>
          <button type="button" className="btn outline" onClick={handleClose} disabled={busy}>
            Cancel
          </button>
          <button
            type="button"
            className={`btn ${confirmVariants[type] ?? 'btn--primary'}`}
            onClick={handleConfirm}
            disabled={busy || (type === 'start' && !idTag.trim())}
          >
            {busy && <Spinner label="Executing command" />}
            <span>{busy ? 'Executing…' : confirmLabels[type] ?? 'Confirm'}</span>
          </button>
        </>
      }
    >
      {type === 'start' && (
        <>
          <p>
            Send an OCPP <code className="mono">RemoteStartTransaction</code> command to{' '}
            <strong>{station?.id}</strong> (Connector #{connector?.id ?? 1}).
          </p>
          <label className="modal__field">
            Authorization ID Tag (RFID / Operator Token)
            <input
              className="input mono"
              value={idTag}
              onChange={(e) => setIdTag(e.target.value)}
              disabled={busy}
              placeholder="e.g. OPERATOR-01 or RFID-8842"
            />
          </label>
        </>
      )}

      {type === 'stop' && (
        <>
          <p>
            This will send <code className="mono">RemoteStopTransaction</code> to halt power delivery
            and finalize the Charge Detail Record (CDR).
          </p>
          <div className="modal__summary">
            <div className="modal__summary-row">
              <span>Charge Point</span>
              <strong className="mono">{station?.id}</strong>
            </div>
            <div className="modal__summary-row">
              <span>Transaction ID</span>
              <strong className="mono">{connector?.transactionId}</strong>
            </div>
            <div className="modal__summary-row">
              <span>Energy Delivered</span>
              <strong>{connector?.metrics?.energyKwh?.toFixed(2) ?? '0.00'} kWh</strong>
            </div>
          </div>
        </>
      )}

      {type === 'reset' && (
        <>
          <p>
            Issue an OCPP <code className="mono">Reset</code> request to{' '}
            <strong>{station?.id}</strong> to clear active fault conditions
            {connector?.errorCode && connector.errorCode !== 'NoError'
              ? ` (${connector.errorCode})`
              : ''}
            .
          </p>
          <label className="modal__field">
            Reset Type
            <select
              className="input"
              value={resetType}
              onChange={(e) => setResetType(e.target.value)}
              disabled={busy}
            >
              <option value="Soft">Soft Reset (Reboot OCPP firmware stack)</option>
              <option value="Hard">Hard Reset (Full hardware power cycle)</option>
            </select>
          </label>
        </>
      )}

      {type === 'unlock' && (
        <p>
          Send <code className="mono">UnlockConnector</code> to release the cable locking actuator on{' '}
          <strong>{station?.id}</strong> Connector #{connector?.id ?? 1}.
        </p>
      )}

      {type === 'availability' && (
        <>
          <p>
            Send <code className="mono">ChangeAvailability</code> to put{' '}
            <strong>{station?.id}</strong> in or out of service for maintenance.
          </p>
          <label className="modal__field">
            Target Availability
            <select
              className="input"
              value={availabilityType}
              onChange={(e) => setAvailabilityType(e.target.value)}
              disabled={busy}
            >
              <option value="Operative">Operative (Accept charging sessions)</option>
              <option value="Inoperative">Inoperative (Maintenance lock)</option>
            </select>
          </label>
        </>
      )}

      {type === 'diagnostics' && (
        <p>
          Request <code className="mono">GetDiagnostics</code> from{' '}
          <strong>{station?.id}</strong> to upload recent OCPP controller logs and fault traces to
          the CPMS diagnostics bucket.
        </p>
      )}

      {busy && (
        <div className="modal__status" role="status">
          <Spinner label="Waiting for OCPP handshake" />
          <span>
            Awaiting WebSocket handshake for{' '}
            <code className="mono">{handshakeCommands[type]}</code>…
          </span>
        </div>
      )}
    </Modal>
  );
}
