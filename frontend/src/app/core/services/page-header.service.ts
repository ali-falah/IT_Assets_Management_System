import { Injectable, TemplateRef, inject, signal } from '@angular/core';
import { NavigationCancel, NavigationEnd, NavigationError, NavigationStart, Router } from '@angular/router';
import { filter } from 'rxjs/operators';

export interface PageHeaderConfig {
  title: string;
  subtitle?: string | null;
  backUrl?: string | null;
}

@Injectable({
  providedIn: 'root'
})
export class PageHeaderService {
  private router = inject(Router);
  private currentPath = this.pathOf(this.router.url);

  title = signal<string>('');
  subtitle = signal<string | null>(null);
  backUrl = signal<string | null>(null);
  actionsTemplate = signal<TemplateRef<any> | null>(null);

  private pendingState: {
    title: string;
    subtitle: string | null;
    backUrl: string | null;
    actionsTemplate: TemplateRef<any> | null;
  } | null = null;

  constructor() {
    this.router.events.pipe(
      filter(event =>
        event instanceof NavigationStart
        || event instanceof NavigationEnd
        || event instanceof NavigationCancel
        || event instanceof NavigationError
      )
    ).subscribe(event => {
      if (event instanceof NavigationStart) {
        const nextPath = this.pathOf(event.url);
        if (nextPath === this.currentPath) return;
        this.pendingState = {
          title: this.title(),
          subtitle: this.subtitle(),
          backUrl: this.backUrl(),
          actionsTemplate: this.actionsTemplate(),
        };
        this.clear();
        return;
      }

      if (event instanceof NavigationEnd) {
        this.currentPath = this.pathOf(event.url);
        this.pendingState = null;
        return;
      }

      // A guard or resolver blocked the navigation: restore the page that is
      // still on screen, otherwise its header and actions stay blank.
      if (event instanceof NavigationCancel || event instanceof NavigationError) {
        const previous = this.pendingState;
        this.pendingState = null;
        if (!previous) return;
        this.title.set(previous.title);
        this.subtitle.set(previous.subtitle);
        this.backUrl.set(previous.backUrl);
        this.actionsTemplate.set(previous.actionsTemplate);
      }
    });
  }

  private pathOf(url: string): string {
    return (url || '').split('?')[0].split('#')[0];
  }

  setHeader(config: PageHeaderConfig) {
    this.title.set(config.title);
    this.subtitle.set(config.subtitle ?? null);
    this.backUrl.set(config.backUrl ?? null);
  }

  setActions(template: TemplateRef<any> | null) {
    this.actionsTemplate.set(template);
  }

  clear() {
    this.title.set('');
    this.subtitle.set(null);
    this.backUrl.set(null);
    this.actionsTemplate.set(null);
  }
}
