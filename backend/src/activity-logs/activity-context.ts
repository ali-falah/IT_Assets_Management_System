import { CallHandler, ExecutionContext, Injectable, NestInterceptor } from '@nestjs/common';
import { AsyncLocalStorage } from 'async_hooks';
import { Observable } from 'rxjs';

export interface ActivityActor {
  userId: string;
  name?: string;
}

@Injectable()
export class ActivityContextService {
  private readonly storage = new AsyncLocalStorage<ActivityActor>();

  run<T>(actor: ActivityActor, callback: () => T): T {
    return this.storage.run(actor, callback);
  }

  get(): ActivityActor | undefined {
    return this.storage.getStore();
  }
}

@Injectable()
export class ActivityContextInterceptor implements NestInterceptor {
  constructor(private readonly activityContext: ActivityContextService) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const request = context.switchToHttp().getRequest();
    const user = request.user;
    if (!user?.userId) {
      return next.handle();
    }

    const actor = { userId: user.userId, name: user.name };
    return new Observable((subscriber) => {
      this.activityContext.run(actor, () => {
        next.handle().subscribe(subscriber);
      });
    });
  }
}
