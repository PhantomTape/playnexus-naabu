export interface NaabuResult {
  id: string;
  target: string;
  ports?: string;
  startTime: Date;
  endTime?: Date;
  duration?: number;
  hosts: NaabuHost[];
  status: 'running' | 'completed' | 'stopped' | 'error';
  progress: number;
  error?: string;
}

export interface NaabuHost {
  ip: string;
  ports: NaabuPort[];
  timestamp: Date;
}

export interface NaabuPort {
  port: number;
  protocol: 'tcp' | 'udp';
  state: 'open' | 'closed' | 'filtered';
}

export interface NaabuOptions {
  target: string;
  ports?: string;
  topPorts?: number;
  excludePorts?: string;
  rate?: number;
  timeout?: number;
  retries?: number;
  host?: boolean;
  scanAllPorts?: boolean;
  scanType?: 'syn' | 'connect';
  sourceIp?: string;
  interface?: string;
  exclude?: string;
  excludeFile?: string;
  json?: boolean;
  csv?: boolean;
  verbose?: boolean;
  noColor?: boolean;
  silent?: boolean;
  stats?: boolean;
}

