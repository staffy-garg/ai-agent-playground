import { useCallback, useEffect, useState } from 'react';
import { errorMessage } from '../services/api.js';

// Loads data on mount; reload() fetches it again.
export function useLoad(loader) {
  const [state, setState] = useState({ data: null, error: null, loading: true });
  const reload = useCallback(
    () =>
      loader()
        .then((data) => setState({ data, error: null, loading: false }))
        .catch((error) => setState((s) => ({ ...s, error: errorMessage(error), loading: false }))),
    [loader],
  );
  useEffect(() => { reload(); }, [reload]);
  return { ...state, reload };
}
