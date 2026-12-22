import { describe, expect, it } from 'vitest';
import { calcularEnvio, costeEnvio } from './envio';

describe('calcularEnvio', () => {
  it('Erandio: solo la salida, gratis desde 60 €', () => {
    const c = calcularEnvio('48950', 40);
    expect(c).toMatchObject({ estado: 'ok', tarifa: 2, coste: 2, gratisDesde: 60, faltaParaGratis: 20, faltaParaMinimo: 0 });
  });

  it('Barakaldo tiene precio especial aunque esté a 7 km', () => {
    expect(calcularEnvio('48902', 40)).toMatchObject({ estado: 'ok', localidad: 'Barakaldo', tarifa: 2, gratisDesde: 60 });
  });

  it('cobra 2 € + 0,25 €/km redondeado a 0,50 €, con el tramo de gratis por km', () => {
    expect(calcularEnvio('48940', 40)).toMatchObject({ localidad: 'Leioa', tarifa: 3.5, gratisDesde: 75 });
    expect(calcularEnvio('48550', 40)).toMatchObject({ localidad: 'Muskiz', tarifa: 7.5, gratisDesde: 180 });
    expect(calcularEnvio('48130', 40)).toMatchObject({ localidad: 'Bakio', tarifa: 10, gratisDesde: 180 });
  });

  it('envío gratis al llegar al importe del tramo', () => {
    expect(costeEnvio('48950', 60)).toBe(0);
    expect(costeEnvio('48950', 59.99)).toBe(2);
  });

  it('avisa de lo que falta para el pedido mínimo', () => {
    expect(calcularEnvio('48950', 22.5)).toMatchObject({ faltaParaMinimo: 7.5 });
  });

  it('CP incompleto o fuera de Bizkaia', () => {
    expect(calcularEnvio('489', 50).estado).toBe('sin_cp');
    expect(calcularEnvio('28001', 50).estado).toBe('fuera_zona');
    expect(costeEnvio('28001', 50)).toBe(0);
  });
});
