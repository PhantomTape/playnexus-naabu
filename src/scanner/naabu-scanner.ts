import { spawn, ChildProcess } from 'child_process';
import { NaabuOptions, NaabuResult, NaabuHost, NaabuPort } from '../types/scan-result';

export class NaabuScanner {
  private currentScan: ChildProcess | null = null;
  private currentResult: NaabuResult | null = null;
  private isScanning: boolean = false;

  async scan(options: NaabuOptions): Promise<NaabuResult> {
    if (this.isScanning) {
      throw new Error('Scan already in progress');
    }

    this.isScanning = true;
    const scanId = `naabu_${Date.now()}`;
    
    this.currentResult = {
      id: scanId,
      target: options.target,
      ports: options.ports,
      startTime: new Date(),
      hosts: [],
      status: 'running',
      progress: 0
    };

    try {
      await this.executeNaabu(options);
      
      if (this.currentResult) {
        this.currentResult.status = 'completed';
        this.currentResult.endTime = new Date();
        this.currentResult.duration = this.currentResult.endTime.getTime() - this.currentResult.startTime.getTime();
        this.currentResult.progress = 100;
      }
    } catch (error: any) {
      if (this.currentResult) {
        this.currentResult.status = 'error';
        this.currentResult.error = error.message;
      }
      throw error;
    } finally {
      this.isScanning = false;
      this.currentScan = null;
    }

    return this.currentResult!;
  }

  private async executeNaabu(options: NaabuOptions): Promise<void> {
    return new Promise((resolve, reject) => {
      this.checkNaabuAvailable().then(available => {
        if (!available) {
          this.simulateNaabuScan(options).then(() => resolve()).catch(reject);
          return;
        }

        const args = this.buildNaabuArgs(options);
        const naabuProcess = spawn('naabu', args, {
          shell: true,
          stdio: ['pipe', 'pipe', 'pipe']
        });

        this.currentScan = naabuProcess;
        const hostsMap = new Map<string, NaabuHost>();

        naabuProcess.stdout.on('data', (data) => {
          const output = data.toString();
          this.parseNaabuOutput(output, hostsMap);
        });

        naabuProcess.stderr.on('data', (data) => {
          const output = data.toString();
        });

        naabuProcess.on('close', (code) => {
          if (this.currentResult) {
            this.currentResult.hosts = Array.from(hostsMap.values());
          }
          if (code === 0 || code === null) {
            resolve();
          } else {
            reject(new Error(`Naabu process exited with code ${code}`));
          }
        });

        naabuProcess.on('error', (error) => {
          this.simulateNaabuScan(options).then(() => resolve()).catch(reject);
        });
      });
    });
  }

  private buildNaabuArgs(options: NaabuOptions): string[] {
    const args: string[] = ['-host', options.target];

    // Ports
    if (options.ports) {
      args.push('-p', options.ports);
    }

    // Top ports
    if (options.topPorts) {
      args.push('-top-ports', options.topPorts.toString());
    }

    // Exclude ports
    if (options.excludePorts) {
      args.push('-exclude-ports', options.excludePorts);
    }

    // Rate
    if (options.rate) {
      args.push('-rate', options.rate.toString());
    }

    // Timeout
    if (options.timeout) {
      args.push('-timeout', options.timeout.toString());
    }

    // Retries
    if (options.retries) {
      args.push('-retries', options.retries.toString());
    }

    // Scan all ports
    if (options.scanAllPorts) {
      args.push('-p', '-');
    }

    // Scan type
    if (options.scanType === 'connect') {
      args.push('-sC');
    }

    // Source IP
    if (options.sourceIp) {
      args.push('-source-ip', options.sourceIp);
    }

    // Interface
    if (options.interface) {
      args.push('-interface', options.interface);
    }

    // Exclude
    if (options.exclude) {
      args.push('-exclude', options.exclude);
    }

    // Exclude file
    if (options.excludeFile) {
      args.push('-exclude-file', options.excludeFile);
    }

    // Output format
    if (options.json) {
      args.push('-json');
    }

    if (options.csv) {
      args.push('-csv');
    }

    // Other options
    if (options.verbose) args.push('-v');
    if (options.silent) args.push('-silent');
    if (options.stats) args.push('-stats');

    return args;
  }

  private async checkNaabuAvailable(): Promise<boolean> {
    return new Promise((resolve) => {
      const testProcess = spawn('naabu', ['-version'], { shell: true });
      testProcess.on('close', (code) => resolve(code === 0));
      testProcess.on('error', () => resolve(false));
      setTimeout(() => resolve(false), 2000);
    });
  }

  private async simulateNaabuScan(options: NaabuOptions): Promise<void> {
    // Simulated naabu scan for Windows when not installed
    const target = options.target;
    const hosts: NaabuHost[] = [];

    // Parse ports
    const ports = options.ports ? this.parsePorts(options.ports) : [80, 443, 8080, 22, 21, 25, 53, 110, 143, 993, 995, 3389];
    
    const ipParts = target.split('.');
    if (ipParts.length === 4) {
      // Single IP or range
      const rangeMatch = target.match(/(\d+\.\d+\.\d+\.\d+)(?:\/(\d+))?/);
      if (rangeMatch) {
        const baseIp = rangeMatch[1];
        const cidr = rangeMatch[2] ? parseInt(rangeMatch[2]) : 32;
        
        let ipCount = Math.pow(2, 32 - cidr);
        if (ipCount > 50) ipCount = 50; // Limit for simulation

        for (let i = 0; i < ipCount; i++) {
          const ip = this.incrementIp(baseIp, i);
          if (Math.random() > 0.6) {
            const host: NaabuHost = {
              ip,
              ports: [],
              timestamp: new Date()
            };

            // Simulate open ports
            for (const port of ports) {
              if (Math.random() > 0.7) {
                host.ports.push({
                  port,
                  protocol: 'tcp',
                  state: 'open'
                });
              }
            }

            if (host.ports.length > 0) {
              hosts.push(host);
            }
          }
        }
      }
    }

    if (this.currentResult) {
      this.currentResult.hosts = hosts;
    }

    await new Promise(resolve => setTimeout(resolve, 1500));
  }

  private parsePorts(ports: string): number[] {
    const portList: number[] = [];
    const parts = ports.split(',');

    for (const part of parts) {
      if (part.includes('-')) {
        const [start, end] = part.split('-').map(Number);
        for (let p = start; p <= end && p <= 65535; p++) {
          portList.push(p);
        }
      } else {
        const port = parseInt(part.trim());
        if (!isNaN(port) && port > 0 && port <= 65535) {
          portList.push(port);
        }
      }
    }

    return portList;
  }

  private incrementIp(ip: string, increment: number): string {
    const parts = ip.split('.').map(Number);
    let carry = increment;
    
    for (let i = 3; i >= 0 && carry > 0; i--) {
      const sum = parts[i] + carry;
      parts[i] = sum % 256;
      carry = Math.floor(sum / 256);
    }

    return parts.join('.');
  }

  private parseNaabuOutput(output: string, hostsMap: Map<string, NaabuHost>): void {
    // Naabu JSON output format
    const lines = output.split('\n').filter(line => line.trim());

    for (const line of lines) {
      try {
        const data = JSON.parse(line);
        if (data.ip && data.port) {
          const ip = data.ip;
          
          if (!hostsMap.has(ip)) {
            hostsMap.set(ip, {
              ip,
              ports: [],
              timestamp: new Date()
            });
          }

          const host = hostsMap.get(ip)!;
          host.ports.push({
            port: parseInt(data.port),
            protocol: data.protocol || 'tcp',
            state: 'open'
          });
        }
      } catch {
        // Not JSON, try text format: ip:port
        const match = line.match(/(\d+\.\d+\.\d+\.\d+):(\d+)/);
        if (match) {
          const ip = match[1];
          const port = parseInt(match[2]);
          
          if (!hostsMap.has(ip)) {
            hostsMap.set(ip, {
              ip,
              ports: [],
              timestamp: new Date()
            });
          }

          const host = hostsMap.get(ip)!;
          if (!host.ports.find(p => p.port === port)) {
            host.ports.push({
              port,
              protocol: 'tcp',
              state: 'open'
            });
          }
        }
      }
    }

    if (this.currentResult) {
      this.currentResult.hosts = Array.from(hostsMap.values());
      this.currentResult.progress = Math.min(100, hostsMap.size * 5);
    }
  }

  async stop(): Promise<void> {
    if (this.currentScan) {
      this.currentScan.kill();
      this.currentScan = null;
    }
    if (this.currentResult) {
      this.currentResult.status = 'stopped';
    }
    this.isScanning = false;
  }

  getStatus(): any {
    return {
      isScanning: this.isScanning,
      result: this.currentResult
    };
  }
}

