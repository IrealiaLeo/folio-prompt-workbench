export interface CollapseHandshakePort {
  requestCollapse(): Promise<number>;
  confirmCollapse(requestId: number): Promise<boolean>;
  rejectCollapse(requestId: number): Promise<void>;
}

interface CollapseCoordinatorOptions {
  platform: CollapseHandshakePort;
  prepare: () => Promise<boolean>;
  onFailure: (message: string) => void;
}

export class CollapseCoordinator {
  private readonly flights = new Map<number, Promise<boolean>>();
  private readonly completed = new Map<number, boolean>();

  constructor(private readonly options: CollapseCoordinatorOptions) {}

  async request(): Promise<boolean> {
    const requestId = await this.options.platform.requestCollapse();
    return this.handle(requestId);
  }

  handle(requestId: number): Promise<boolean> {
    const completed = this.completed.get(requestId);
    if (completed !== undefined) return Promise.resolve(completed);
    const current = this.flights.get(requestId);
    if (current) return current;
    const flight = this.run(requestId)
      .then((result) => {
        this.completed.set(requestId, result);
        if (this.completed.size > 16) {
          this.completed.delete(this.completed.keys().next().value as number);
        }
        return result;
      })
      .finally(() => {
        if (this.flights.get(requestId) === flight) this.flights.delete(requestId);
      });
    this.flights.set(requestId, flight);
    return flight;
  }

  private async run(requestId: number): Promise<boolean> {
    try {
      if (!(await this.options.prepare())) {
        await this.options.platform.rejectCollapse(requestId);
        this.options.onFailure("草稿保存失败，窗口未收起；当前内容已保留。");
        return false;
      }
      return this.options.platform.confirmCollapse(requestId);
    } catch {
      await this.options.platform.rejectCollapse(requestId).catch(() => undefined);
      this.options.onFailure("收起请求失败，窗口保持打开，请重试。");
      return false;
    }
  }
}
