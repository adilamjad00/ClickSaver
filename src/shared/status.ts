export const WORKER_STATUS_REQUEST = 'CLICKSAVER_WORKER_STATUS';

export type WorkerStatus = {
  ready: true;
  version: string;
};

export function isWorkerStatus(value: unknown): value is WorkerStatus {
  return typeof value === 'object'
    && value !== null
    && 'ready' in value
    && value.ready === true
    && 'version' in value
    && typeof value.version === 'string';
}
