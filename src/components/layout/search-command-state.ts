export function hasSearchFailure(portfolioError: boolean, partial: boolean, buildingsError: boolean) {
  return portfolioError || partial || buildingsError;
}

export async function retrySearch(refetchPortfolio: () => Promise<unknown>, refetchBuildings: () => Promise<unknown>) {
  await Promise.allSettled([refetchPortfolio(), refetchBuildings()]);
}
