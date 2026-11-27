// JIT, without decorator syntax: Component(...) is applied as a plain function,
// so the build needs no TypeScript decorator support.
import '@angular/compiler';
import { Component, createComponent, provideZonelessChangeDetection, signal } from '@angular/core';
import { createApplication } from '@angular/platform-browser';

class Panel {
  cuenta = signal(0);
  texto = signal('');
}
Component({
  selector: 'panel-prueba',
  template: `
    <div>
      <button data-prueba="sumar" (click)="cuenta.set(cuenta() + 1)">Sumar</button>
      <span data-prueba="cuenta">{{ cuenta() }}</span>
      <input data-prueba="texto" [value]="texto()" (input)="texto.set($any($event.target).value)" />
      <span data-prueba="eco">{{ texto() }}</span>
    </div>`,
})(Panel);

const app = createApplication({ providers: [provideZonelessChangeDetection()] });

export async function montar(host) {
  const appRef = await app;
  const ref = createComponent(Panel, { hostElement: host, environmentInjector: appRef.injector });
  appRef.attachView(ref.hostView);
  ref.changeDetectorRef.detectChanges();
  return {
    desmontar: () => {
      appRef.detachView(ref.hostView);
      ref.destroy();
    },
  };
}
