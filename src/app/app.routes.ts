import { inject } from '@angular/core';
import { CanActivateFn, Router, Routes } from '@angular/router';
import { MissYouGateService } from './core/services/miss-you-gate.service';
import { SiteEntryService } from './core/services/site-entry.service';

const welcomeGuard: CanActivateFn = (route) => {
  if (route.queryParamMap.get('openMissYouGate') === '1') return true;
  const entry = inject(SiteEntryService);
  const router = inject(Router);
  return entry.hasSeenWelcome() ? router.createUrlTree(['/events']) : true;
};

const missYouGuard: CanActivateFn = () => {
  const gate = inject(MissYouGateService);
  const router = inject(Router);
  return gate.isUnlocked() ? true : router.createUrlTree(['/'], { queryParams: { openMissYouGate: '1' } });
};

export const routes: Routes = [
  {
    path: '',
    pathMatch: 'full',
    canActivate: [welcomeGuard],
    loadComponent: () => import('./features/home/home.page').then((m) => m.WelcomePage)
  },
  {
    path: 'events',
    loadComponent: () => import('./features/events/events.page').then((m) => m.EventHubPage)
  },
  {
    path: 'october-20',
    loadComponent: () => import('./features/october-20/october-20.page').then((m) => m.October20Page)
  },
  {
    path: 'time-post-office',
    loadComponent: () => import('./features/time-post-office/time-post-office.page').then((m) => m.TimePostOfficePage)
  },
  {
    path: 'our-home',
    loadComponent: () => import('./features/our-home/our-home.page').then((m) => m.OurHomePage)
  },
  {
    path: 'museum',
    loadComponent: () => import('./features/museum/museum.page').then((m) => m.MuseumPage)
  },
  {
    path: 'birthday/home',
    loadComponent: () => import('./features/birthday/birthday-home.component').then((m) => m.BirthdayHomeComponent)
  },
  {
    path: 'birthday',
    loadComponent: () => import('./features/birthday/birthday.page').then((m) => m.BirthdayPage)
  },
  {
    path: 'timeline',
    loadComponent: () => import('./features/timeline/timeline.page').then((m) => m.TimelinePage)
  },
  {
    path: 'memory/:id',
    loadComponent: () => import('./features/memory-detail/memory-detail.page').then((m) => m.MemoryDetailPage)
  },
  {
    path: 'japan-notes',
    loadComponent: () => import('./features/japan-notes/japan-notes.page').then((m) => m.JapanNotesPage)
  },
  {
    path: 'love-treasure',
    loadComponent: () => import('./features/love-treasure/love-treasure.page').then((m) => m.LoveTreasurePage)
  },
  {
    path: 'love-fight',
    loadComponent: () => import('./features/love-fight/love-fight.page').then((m) => m.LoveFightPage)
  },
  {
    path: 'unsaid',
    loadComponent: () => import('./features/unsaid/unsaid.page').then((m) => m.UnsaidPage)
  },
  {
    path: 'hint/miss-you',
    canActivate: [missYouGuard],
    loadComponent: () => import('./features/miss-you/miss-you.page').then((m) => m.MissYouPage)
  },
  {
    path: '**',
    loadComponent: () => import('./features/not-found/not-found.page').then((m) => m.NotFoundPage)
  }
];
