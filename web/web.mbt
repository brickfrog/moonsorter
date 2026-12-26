// The browser app (site/src/lib/wasm.ts) binds each `#export_name` below.
// Keep them in sync with `WasmExports` there.

///|
/// Global indexed ranker instance (WASM is single-threaded, this is fine).
let ranker : Ref[@ranker.IndexedRanker?] = { val: None, }

///|
let pending_ranking : Array[Int32] = []

///|
/// Create a new ranker with item count.
/// Returns true on success.
#export_name("create_ranker")
pub fn create_ranker(count : Int32) -> Bool {
  if count < 2 {
    return false
  }
  ranker.val = Some(@ranker.IndexedRanker::new(count))
  true
}

///|
/// Add a comparison: result 1 = A wins, 2 = tie, 3 = B wins.
/// Returns true on success.
#export_name("add_comparison")
pub fn add_comparison(index_a : Int32, index_b : Int32, result : Int32) -> Bool {
  match ranker.val {
    Some(r) => {
      let res = match result {
        1 => @ranker.AWins
        2 => @ranker.Tie
        _ => @ranker.BWins
      }
      r.update_single_query(index_a, index_b, res)
    }
    None => false
  }
}

///|
#export_name("clear_ranking")
pub fn clear_ranking() -> Unit {
  pending_ranking.clear()
}

///|
#export_name("add_to_ranking")
pub fn add_to_ranking(idx : Int32) -> Unit {
  pending_ranking.push(idx)
}

///|
#export_name("commit_ranking")
pub fn commit_ranking() -> Bool {
  match ranker.val {
    Some(r) => {
      let ok = r.add_ranking(pending_ranking)
      pending_ranking.clear()
      ok
    }
    None => {
      pending_ranking.clear()
      false
    }
  }
}

///|
/// Commit the staged ordering as a prior rather than as an answer.
///
/// Same model effect as `commit_ranking`, but it does not advance progress
/// and cannot be undone. Used for the orderings derived from existing scores.
#export_name("commit_prior_ranking")
pub fn commit_prior_ranking() -> Bool {
  match ranker.val {
    Some(r) => {
      let ok = r.add_prior_ranking(pending_ranking)
      pending_ranking.clear()
      ok
    }
    None => {
      pending_ranking.clear()
      false
    }
  }
}

///|
/// Get the next pair encoded as a single integer.
/// Uses epsilon-greedy exploration when epsilon > 0.
/// Returns -1 when there is no pair.
#export_name("get_next_pair_encoded")
pub fn get_next_pair_encoded(epsilon : Double, random : Double) -> Int32 {
  match ranker.val {
    Some(r) => {
      let pair = r.get_next_pair(epsilon, random)
      match pair {
        Some(next) => next.0 * r.n_items() + next.1
        None => -1
      }
    }
    None => -1
  }
}

///|
/// Set the uncertainty prior used in pair selection.
#export_name("set_uncertainty_prior")
pub fn set_uncertainty_prior(prior : Double) -> Bool {
  match ranker.val {
    Some(r) => {
      r.set_uncertainty_prior(prior)
      true
    }
    None => false
  }
}

///|
/// Set the pair selection policy (0=A-optimal, 1=Thompson top, 2=Thompson neighbor).
#export_name("set_pair_policy")
pub fn set_pair_policy(policy : Int32) -> Bool {
  match ranker.val {
    Some(r) => {
      r.set_pair_policy(policy)
      true
    }
    None => false
  }
}

///|
/// Set sampling seed for uncertainty computations.
#export_name("set_sampling_seed")
pub fn set_sampling_seed(seed : Int32) -> Bool {
  match ranker.val {
    Some(r) => {
      r.set_sampling_seed(seed)
      true
    }
    None => false
  }
}

///|
/// Run uncertainty estimation via bootstrap.
#export_name("compute_uncertainty")
pub fn compute_uncertainty(
  samples : Int32,
  max_iter : Int32,
  top_k : Int32,
) -> Bool {
  match ranker.val {
    Some(r) => r.compute_uncertainty(samples, max_iter, top_k)
    None => false
  }
}

///|
#export_name("get_uncertainty_ready")
pub fn get_uncertainty_ready() -> Bool {
  match ranker.val {
    Some(r) => r.get_uncertainty_ready()
    None => false
  }
}

///|
#export_name("get_uncertainty_samples")
pub fn get_uncertainty_samples() -> Int32 {
  match ranker.val {
    Some(r) => r.get_uncertainty_samples()
    None => 0
  }
}

///|
#export_name("get_uncertainty_top_k")
pub fn get_uncertainty_top_k() -> Int32 {
  match ranker.val {
    Some(r) => r.get_uncertainty_top_k()
    None => 0
  }
}

///|
#export_name("get_uncertainty_width_for")
pub fn get_uncertainty_width_for(index : Int32) -> Int32 {
  match ranker.val {
    Some(r) => r.get_uncertainty_width_for(index)
    None => -1
  }
}

///|
#export_name("get_uncertainty_median_width")
pub fn get_uncertainty_median_width() -> Int32 {
  match ranker.val {
    Some(r) => r.get_uncertainty_median_width()
    None => -1
  }
}

///|
#export_name("get_uncertainty_p90_width")
pub fn get_uncertainty_p90_width() -> Int32 {
  match ranker.val {
    Some(r) => r.get_uncertainty_p90_width()
    None => -1
  }
}

///|
#export_name("get_uncertainty_width_target")
pub fn get_uncertainty_width_target() -> Int32 {
  match ranker.val {
    Some(r) => r.get_uncertainty_width_target()
    None => -1
  }
}

///|
#export_name("get_uncertainty_order_index")
pub fn get_uncertainty_order_index(position : Int32) -> Int32 {
  match ranker.val {
    Some(r) => r.get_uncertainty_order_index(position)
    None => -1
  }
}

///|
#export_name("get_topk_stable_count")
pub fn get_topk_stable_count(threshold : Double) -> Int32 {
  match ranker.val {
    Some(r) => r.get_topk_stable_count(threshold)
    None => 0
  }
}

///|
#export_name("get_rank_ci_low")
pub fn get_rank_ci_low(index : Int32) -> Int32 {
  match ranker.val {
    Some(r) => r.get_rank_ci_low(index)
    None => -1
  }
}

///|
#export_name("get_rank_ci_high")
pub fn get_rank_ci_high(index : Int32) -> Int32 {
  match ranker.val {
    Some(r) => r.get_rank_ci_high(index)
    None => -1
  }
}

///|
#export_name("get_rank_mean")
pub fn get_rank_mean(index : Int32) -> Double {
  match ranker.val {
    Some(r) => r.get_rank_mean(index)
    None => -1.0
  }
}

///|
#export_name("get_topk_confidence")
pub fn get_topk_confidence(index : Int32) -> Double {
  match ranker.val {
    Some(r) => r.get_topk_confidence(index)
    None => -1.0
  }
}

///|
/// Get completed comparisons.
#export_name("get_progress_completed")
pub fn get_progress_completed() -> Int32 {
  match ranker.val {
    Some(r) => r.total_comparisons()
    None => 0
  }
}

///|
/// Get estimated total comparisons.
#export_name("get_progress_estimated")
pub fn get_progress_estimated() -> Int32 {
  match ranker.val {
    Some(r) => r.get_progress().1
    None => 0
  }
}

///|
/// Get rank for a given index. Returns -1 if invalid.
#export_name("get_rank_for")
pub fn get_rank_for(index : Int32) -> Int32 {
  match ranker.val {
    Some(r) =>
      match r.get_rank_for(index) {
        Some(rank) => rank
        None => -1
      }
    None => -1
  }
}

///|
let current_tiers : Ref[Array[Int32]] = { val: [], }

///|
/// Compute tier assignments for all items. Returns number of items.
#export_name("compute_tiers")
pub fn compute_tiers(k : Int32) -> Int32 {
  match ranker.val {
    Some(r) => {
      current_tiers.val = r.get_tiers(k)
      current_tiers.val.length()
    }
    None => {
      current_tiers.val = []
      0
    }
  }
}

///|
/// Get the tier index for a specific item (after compute_tiers).
#export_name("get_tier_for")
pub fn get_tier_for(index : Int32) -> Int32 {
  if index >= 0 && index < current_tiers.val.length() {
    current_tiers.val[index]
  } else {
    -1
  }
}

///|
/// Undo last comparison. Returns true if successful.
#export_name("undo_last")
pub fn undo_last() -> Bool {
  match ranker.val {
    Some(r) => r.undo_last()
    None => false
  }
}
