import { act, render, screen, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';

import {
  AppShell,
  Brand,
  Button,
  buttonClassName,
  Callout,
  Card,
  CodeBlock,
  CostRiskPill,
  Dialog,
  ExamTip,
  HeraldicBadge,
  HorrorStory,
  ProgressBar,
  QuizOption,
  RegionBanner,
  RegionBannerList,
  Source,
  StatusPill,
  Tabs,
  ToastProvider,
  useToast,
  XpBar,
} from '../src/index.js';

describe('Button', () => {
  it('defaults to type="button" and applies the variant classes', () => {
    render(<Button variant="danger">Borrar</Button>);
    const button = screen.getByRole('button', { name: 'Borrar' });
    expect(button).toHaveAttribute('type', 'button');
    expect(button).toHaveClass('rk-btn', 'rk-btn--danger');
    expect(buttonClassName({ size: 'sm', block: true })).toBe('rk-btn rk-btn--sm rk-btn--block');
  });
});

describe('Card', () => {
  it('labels a section with its eyebrow heading', () => {
    render(
      <Card as="section" eyebrow="Mapa del reino" eyebrowId="map">
        contenido
      </Card>,
    );
    expect(screen.getByRole('region', { name: 'Mapa del reino' })).toHaveTextContent('contenido');
    expect(screen.getByRole('heading', { level: 2, name: 'Mapa del reino' })).toBeInTheDocument();
  });
});

describe('ProgressBar and XpBar', () => {
  it('exposes value, range and a readable value text', () => {
    render(<ProgressBar value={3} max={5} label="Progreso" valueText="3 de 5 misiones" />);
    const bar = screen.getByRole('progressbar', { name: 'Progreso' });
    expect(bar).toHaveAttribute('aria-valuenow', '3');
    expect(bar).toHaveAttribute('aria-valuemax', '5');
    expect(bar).toHaveAttribute('aria-valuetext', '3 de 5 misiones');
  });

  it('clamps out-of-range values and survives a zero maximum', () => {
    render(<ProgressBar value={50} max={0} label="Vacío" />);
    const bar = screen.getByRole('progressbar', { name: 'Vacío' });
    expect(bar).toHaveAttribute('aria-valuemax', '1');
    expect(bar).toHaveAttribute('aria-valuenow', '1');
  });

  it('shows caption and amount', () => {
    render(
      <XpBar caption="Nivel 2" amount="40 / 150 XP" value={40} max={150} label="Experiencia" />,
    );
    expect(screen.getByText('Nivel 2')).toBeInTheDocument();
    expect(screen.getByText('40 / 150 XP')).toBeInTheDocument();
  });
});

describe('Pills', () => {
  it('always render the translated text, not only a colour', () => {
    render(
      <>
        <StatusPill status="locked" label="Bloqueada" />
        <CostRiskPill risk="watch" label="Riesgo: vigilar" />
      </>,
    );
    expect(screen.getByText('Bloqueada')).toHaveClass('rk-tag--muted');
    expect(screen.getByText('Riesgo: vigilar')).toHaveClass('rk-tag--bad');
  });
});

describe('RegionBanner', () => {
  it('renders a list item with the status and marks the current region', () => {
    render(
      <RegionBannerList label="Regiones">
        <RegionBanner status="in-progress" icon="1" title="El Taller" current>
          <p>2 de 4</p>
        </RegionBanner>
      </RegionBannerList>,
    );
    const list = screen.getByRole('list', { name: 'Regiones' });
    const item = within(list).getByRole('listitem');
    expect(item).toHaveClass('rk-banner--in-progress');
    expect(item).toHaveAttribute('aria-current', 'step');
    expect(within(item).getByRole('heading', { level: 3, name: 'El Taller' })).toBeInTheDocument();
  });
});

describe('Callouts', () => {
  it('render label, title and content as a note', () => {
    render(
      <>
        <ExamTip label="Dato de examen" title="Clave">
          <p>Recordá esto.</p>
        </ExamTip>
        <Callout kind="cost" label="Costo">
          <p>Es gratis.</p>
        </Callout>
      </>,
    );
    const notes = screen.getAllByRole('note');
    expect(notes[0]).toHaveTextContent('Dato de examen: Clave');
    expect(notes[0]).toHaveTextContent('Recordá esto.');
    expect(notes[1]).toHaveClass('rk-callout--cost');
  });

  it('link the source of a horror story safely', () => {
    render(
      <>
        <HorrorStory
          label="Historia de terror"
          title="El horno"
          source="https://example.org/informe"
          sourceLabel="Informe"
          sourcePrefix="Fuente"
          newTabLabel="se abre en una pestaña nueva"
        >
          <p>Se quemó todo.</p>
        </HorrorStory>
        <Source href="https://example.org/doc" prefix="Fuente" />
      </>,
    );
    const link = screen.getByRole('link', { name: /Informe/ });
    expect(link).toHaveAttribute('href', 'https://example.org/informe');
    expect(link).toHaveAttribute('rel', 'noopener noreferrer');
    expect(link).toHaveAccessibleName('Informe (se abre en una pestaña nueva)');
    expect(screen.getByRole('link', { name: 'https://example.org/doc' })).toBeInTheDocument();
  });
});

describe('CodeBlock', () => {
  const labels = { copyLabel: 'Copiar', copiedLabel: 'Copiado', copyFailedLabel: 'No se pudo' };

  it('copies the code and announces it', async () => {
    const writeText = vi.fn(() => Promise.resolve());
    render(<CodeBlock code="hornear --pan" language="bash" writeText={writeText} {...labels} />);
    await userEvent.click(screen.getByRole('button', { name: 'Copiar' }));
    expect(writeText).toHaveBeenCalledWith('hornear --pan');
    expect(await screen.findByRole('button', { name: 'Copiado' })).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Copiado');
  });

  it('reports a failed copy', async () => {
    const writeText = vi.fn(() => Promise.reject(new Error('denied')));
    render(<CodeBlock code="x" writeText={writeText} {...labels} />);
    await userEvent.click(screen.getByRole('button', { name: 'Copiar' }));
    expect(await screen.findByRole('button', { name: 'No se pudo' })).toBeInTheDocument();
  });
});

describe('Tabs', () => {
  const tabs = [
    { id: 'a', label: 'Obtenidas', content: <p>panel a</p> },
    { id: 'b', label: 'Pendientes', content: <p>panel b</p> },
  ];

  it('switches panels with click and arrow keys', async () => {
    render(<Tabs label="Insignias" tabs={tabs} />);
    const first = screen.getByRole('tab', { name: 'Obtenidas' });
    expect(first).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('tabpanel', { name: 'Obtenidas' })).toHaveTextContent('panel a');

    first.focus();
    await userEvent.keyboard('{ArrowRight}');
    const second = screen.getByRole('tab', { name: 'Pendientes' });
    expect(second).toHaveFocus();
    expect(second).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('tabpanel', { name: 'Pendientes' })).toHaveTextContent('panel b');

    await userEvent.keyboard('{ArrowRight}');
    expect(first).toHaveFocus();
    await userEvent.keyboard('{End}');
    expect(second).toHaveFocus();
  });
});

describe('Dialog', () => {
  function Harness() {
    const [open, setOpen] = useState(false);
    return (
      <>
        <Button
          onClick={() => {
            setOpen(true);
          }}
        >
          Abrir
        </Button>
        <Dialog
          open={open}
          onClose={() => {
            setOpen(false);
          }}
          title="¿Reiniciar?"
          actions={
            <Button
              onClick={() => {
                setOpen(false);
              }}
            >
              Cancelar
            </Button>
          }
        >
          <p>Se borra todo.</p>
        </Dialog>
      </>
    );
  }

  it('opens as a labelled dialog and closes', async () => {
    render(<Harness />);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Abrir' }));
    const dialog = screen.getByRole('dialog', { name: '¿Reiniciar?' });
    expect(dialog).toHaveTextContent('Se borra todo.');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Cancelar' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});

describe('Toast', () => {
  function Trigger() {
    const toast = useToast();
    return (
      <Button
        onClick={() => {
          toast.push({ title: 'Guardado', description: 'Ajustes guardados', durationMs: 1000 });
        }}
      >
        Guardar
      </Button>
    );
  }

  it('shows toasts in a live region, lets the user dismiss them and expires them', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    render(
      <ToastProvider closeLabel="Cerrar aviso">
        <Trigger />
      </ToastProvider>,
    );
    await user.click(screen.getByRole('button', { name: 'Guardar' }));
    expect(screen.getByText('Guardado').closest('[aria-live="polite"]')).not.toBeNull();
    await user.click(screen.getByRole('button', { name: 'Cerrar aviso' }));
    expect(screen.queryByText('Guardado')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Guardar' }));
    expect(screen.getByText('Ajustes guardados')).toBeInTheDocument();
    act(() => {
      vi.advanceTimersByTime(1100);
    });
    expect(screen.queryByText('Guardado')).not.toBeInTheDocument();
    vi.useRealTimers();
  });

  it('fails loudly outside a provider', () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    expect(() => render(<Trigger />)).toThrow(/ToastProvider/);
    spy.mockRestore();
  });
});

describe('QuizOption', () => {
  it('is a native radio and shows its result with text', async () => {
    const onChange = vi.fn();
    const { rerender } = render(
      <QuizOption type="radio" name="q" value="a" checked={false} onChange={onChange} optionKey="A">
        Levadura
      </QuizOption>,
    );
    await userEvent.click(screen.getByRole('radio', { name: /Levadura/ }));
    expect(onChange).toHaveBeenCalledWith(true);

    rerender(
      <QuizOption
        type="radio"
        name="q"
        value="a"
        checked
        disabled
        onChange={onChange}
        state="incorrect"
        stateLabel="Incorrecta"
        feedback="La levadura no es harina."
      >
        Levadura
      </QuizOption>,
    );
    expect(screen.getByRole('radio')).toBeDisabled();
    expect(screen.getByText('Incorrecta')).toBeInTheDocument();
    expect(screen.getByText('La levadura no es harina.')).toHaveClass(
      'rk-opt__feedback--incorrect',
    );
  });
});

describe('AppShell and HeraldicBadge', () => {
  it('provides landmarks and a skip link to the main content', () => {
    render(
      <AppShell
        skipLabel="Saltar al contenido"
        brand={<Brand title="Reino" subtitle="Cursos" />}
        hud={<p>HUD</p>}
        hudLabel="Tu progreso"
        nav={<ul className="rk-nav" />}
        navLabel="Principal"
      >
        <h1>Inicio</h1>
      </AppShell>,
    );
    expect(screen.getByRole('link', { name: 'Saltar al contenido' })).toHaveAttribute(
      'href',
      '#main',
    );
    expect(screen.getByRole('main')).toHaveAttribute('id', 'main');
    expect(screen.getByRole('banner')).toHaveTextContent('Reino');
    expect(screen.getByRole('navigation', { name: 'Principal' })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Tu progreso' })).toBeInTheDocument();
  });

  it('marks a badge that is not earned yet', () => {
    const { container } = render(
      <HeraldicBadge name="Panadera" description="Horneaste" earned={false} meta="Pendiente" />,
    );
    expect(container.firstChild).toHaveClass('rk-badge--locked');
    expect(screen.getByText('Pendiente')).toBeInTheDocument();
  });
});
