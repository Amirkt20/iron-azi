import client from '@prometheus-io/client';
export function metrics(role) {
  const reg = new client.Registry(); reg.setDefaultLabels({ role }); client.collectDefaultMetrics({ register: reg });
  return {
    reg,
    http: new client.Histogram({ name: 'http_request_duration_seconds', help: 'Time to answer a request', labelNames: ['method', 'route', 'status'], buckets: [.005, .01, .025, .05, .1, .25, .5, 1, 2.5, 10], registers: [reg] }),
    jobs: new client.Histogram({ name: 'photo_job_duration_seconds', help: 'Time a worker spent on a photo', labelNames: ['result'], buckets: [1, 2.5, 5, 10, 20, 40, 60], registers: [reg] }),
    gauge: (name, help, collect) => new client.Gauge({ name, help, registers: [reg], async collect() { this.set(await collect()); } }),
  };
}
