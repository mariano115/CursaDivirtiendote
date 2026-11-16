import { describe, expect, it } from 'vitest';

import { verifierPolicyN0 } from '../src/verifiers/policy-n0.js';
import { isReadOnlyPermission, verifierSpecs } from '../src/verifiers/specs.js';
import { fencedBlocks, readPackageFile } from './helpers.js';

const POLICY_FILE = 'policies/aq-verifier-readonly.n0.json';

interface PolicyStatement {
  Sid?: string;
  Effect: string;
  Action: string | string[];
  Resource: string | string[];
}
interface PolicyDocument {
  Version: string;
  Statement: PolicyStatement[];
}

const asList = (value: string | string[]): string[] => (Array.isArray(value) ? value : [value]);

function policyActions(policy: PolicyDocument): string[] {
  return policy.Statement.flatMap((statement) => asList(statement.Action));
}

const fromFile = JSON.parse(readPackageFile(POLICY_FILE)) as PolicyDocument;

describe('aq-verifier-readonly-n0', () => {
  it('the JSON file is the same document as the policy in the source code', () => {
    expect(fromFile).toEqual(JSON.parse(JSON.stringify(verifierPolicyN0)));
  });

  it('is a well-formed IAM identity policy of Allow statements', () => {
    expect(fromFile.Version).toBe('2012-10-17');
    expect(fromFile.Statement.length).toBeGreaterThan(0);
    const sids = fromFile.Statement.map((s) => s.Sid);
    expect(new Set(sids).size).toBe(sids.length);
    for (const statement of fromFile.Statement) {
      expect(statement.Sid).toMatch(/^[A-Za-z0-9]+$/);
      expect(statement.Effect).toBe('Allow');
      expect(Object.keys(statement).sort()).toEqual(['Action', 'Effect', 'Resource', 'Sid']);
      for (const resource of asList(statement.Resource))
        expect(resource === '*' || resource.startsWith('arn:aws:'), resource).toBe(true);
    }
    // Managed policy size limit: 6,144 characters without white space (IAM quotas).
    expect(JSON.stringify(fromFile).replace(/\s/g, '').length).toBeLessThan(6144);
  });

  it('only allows explicit read actions, with no wildcards', () => {
    for (const action of policyActions(fromFile)) {
      expect(action).not.toContain('*');
      expect(isReadOnlyPermission(action), action).toBe(true);
    }
  });

  it('its actions are exactly the union of requiredPermissions of the N0 verifier specs', () => {
    const union = new Set(verifierSpecs.flatMap((spec) => spec.requiredPermissions));
    const actions = policyActions(fromFile);
    expect(new Set(actions).size).toBe(actions.length);
    expect(new Set(actions)).toEqual(union);
  });

  it('is the same document the learner saves in n0-m07', () => {
    const block = fencedBlocks(readPackageFile('content/es/n0/n0-m07.mdx')).find((b) =>
      b.body.includes("cat > aq-verifier-readonly-n0.json <<'EOF'"),
    );
    if (block === undefined) throw new Error('policy block not found in n0-m07.mdx');
    const json = block.body.split("<<'EOF'\n")[1]?.split('\nEOF')[0] ?? '';
    expect(JSON.parse(json)).toEqual(fromFile);
  });
});
