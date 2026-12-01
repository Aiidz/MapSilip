import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';

function load(file, modules = {}, globals = {}) {
  const exports = {};
  const jsx = (type, props) => ({ type, props });
  const source = ts.transpileModule(readFileSync(file, 'utf8'), {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      jsx: ts.JsxEmit.ReactJSX,
      target: ts.ScriptTarget.ES2022,
    },
  }).outputText;
  vm.runInNewContext(source, {
    ...globals,
    exports,
    require: (n) =>
      n === 'react/jsx-runtime'
        ? { jsx, jsxs: jsx }
        : modules[n] ?? {},
  });
  return exports;
}

test('TenantDropdown renders hidden input for form submission and summary label', () => {
  let stateValue = 'gcash';
  const react = {
    useState: () => [stateValue, (v) => { stateValue = v; }],
    useRef: (init) => ({ current: init }),
    useEffect: () => {},
    useCallback: (fn) => fn,
  };
  const { TenantDropdown } = load(
    'app/components/TenantFormControls.tsx',
    { react, './Icon': { Icon: () => null } }
  );

  const tree = TenantDropdown({
    name: 'method',
    value: 'gcash',
    onChange: () => {},
    options: [
      { value: 'gcash', label: 'GCash' },
      { value: 'bank_transfer', label: 'Bank transfer' },
    ],
  });

  const stringified = JSON.stringify(tree);
  assert.ok(stringified.includes('gcash'), 'Includes value gcash');
  assert.ok(stringified.includes('GCash'), 'Includes label GCash');
  assert.ok(stringified.includes('"name":"method"'), 'Includes hidden input name method');
});

test('TenantFileDropzone renders upload dropzone and accepts file requirements', () => {
  const react = {
    useState: (_init) => [_init, () => {}],
    useRef: () => ({ current: null }),
    useEffect: () => {},
    useCallback: (fn) => fn,
  };
  const { TenantFileDropzone } = load(
    'app/components/TenantFormControls.tsx',
    { react, './Icon': { Icon: () => null } }
  );

  const tree = TenantFileDropzone({
    name: 'file',
    required: true,
    accept: 'image/jpeg,image/png,application/pdf',
    title: 'Choose receipt file',
    subtitle: 'JPG, PNG or PDF up to 2MB',
  });

  const stringified = JSON.stringify(tree);
  assert.ok(stringified.includes('Choose receipt file'), 'Contains dropzone title');
  assert.ok(stringified.includes('JPG, PNG or PDF up to 2MB'), 'Contains dropzone subtitle');
  assert.ok(stringified.includes('"required":true'), 'FileInput is required');
});

test('CalendarDateInput keeps the ISO date in the form and exposes a calendar button', () => {
  const react = {
    useState: initial => [typeof initial === 'function' ? initial() : initial, () => {}],
    useRef: () => ({ current: null }),
    useId: () => 'visit-calendar',
  };
  const { CalendarDateInput } = load('app/components/CalendarDateInput.tsx', {
    react, './Icon': { Icon: () => null },
  });
  const [input, trigger, popup] = CalendarDateInput({
    name: 'visit_on',
    value: '2026-11-12',
    min: '2026-11-10',
    required: true,
  }).props.children;

  assert.equal(input.props.name, 'visit_on');
  assert.equal(input.props.value, '2026-11-12');
  assert.equal(input.props.required, true);
  assert.equal(trigger.props['aria-label'], 'Open calendar');
  assert.equal(trigger.props.popoverTarget, popup.props.id);

  const validity = [];
  input.props.ref({ setCustomValidity: message => validity.push(message) });
  for (const value of ['2026-11-09', '2026-11-31', '2026-11-12']) {
    input.props.onChange({ target: { value } });
  }
  assert.deepEqual(validity, ['', 'Choose a date within the allowed range.', 'Enter a valid date in YYYY-MM-DD format.', '']);
});
