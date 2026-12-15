import { DeepClaimResourceIcon } from './renderer/DeepClaimIcons';
import { RESOURCE_CATALOG, resourceQuantity, resourceSaleValue, resourceTotal } from '@/lib/deepClaim/catalog';
import type { DeepClaimResources } from '@/lib/deepClaim/types';
import './deepClaimPayoff.css';

/** The cart carries the highest-value unit actually in this load. Never a random preview. */
export function DeepClaimPayoff({ resources, stored }: { resources: DeepClaimResources; stored: boolean }) {
  const [featured] = RESOURCE_CATALOG.filter(item => resourceQuantity(resources, item.id) > 0)
    .sort((a, b) => b.sell_price - a.sell_price);
  if (!featured) return null;
  const units = resourceTotal(resources);
  return <div className="dcl-payoff" data-dc-payoff={stored ? 'stored' : 'staged'}>
    <div className="dcl-payoff-tunnel" aria-hidden="true">
      <svg viewBox="0 0 80 60" shapeRendering="crispEdges" focusable="false">
        <path fill="#263433" d="M0 4H80V60H0Z" />
        <path fill="#38463e" d="M5 5H75V12H64V17H58V14H20V22H9V28H5ZM0 36H13V50H0ZM60 35H74V30H80V50H65Z" />
        <path fill="#162123" d="M18 12H63V46H18Z" />
        <path fill="#24302e" d="M21 15H59V44H21Z" />
        <path fill="#354036" d="M27 20H53V47H27Z" />
        <path fill="#47382d" d="M10 9H17V49H10ZM64 9H71V49H64ZM7 3H74V11H7ZM17 11H26V15H22V19H17ZM55 11H64V19H59V15H55Z" />
        <path fill="#795436" d="M11 9H15V46H11ZM65 9H69V46H65ZM8 4H73V8H8ZM17 10H23V13H20V16H17ZM58 10H64V16H61V13H58Z" />
        <path fill="#b37f4d" d="M8 4H73V5H8ZM14 11H15V44H14ZM65 11H66V44H65Z" />
        <path fill="#657370" d="M9 9H17V12H9ZM64 9H72V12H64ZM9 41H17V44H9ZM64 41H72V44H64Z" />
        {[12, 67].map(x => <g key={x} transform={`translate(${x} 20)`}>
          <path fill="#b06d30" opacity=".22" d="M-6 -4H9V10H-6Z" />
          <path fill="#301f16" d="M-2 -1H5V8H-2Z" />
          <path fill="#e39747" d="M-1 0H4V6H-1Z" />
          <path fill="#fff2ac" d="M0 1H3V5H0Z" />
        </g>)}
        <path fill="#1b2423" d="M0 48H80V60H0ZM2 43H7V49H2ZM72 46H80V51H72Z" />
        <path fill="#49392d" d="M0 55H80V60H0Z" />
        <path fill="#966441" d="M5 54H14V58H5ZM25 54H34V58H25ZM46 54H55V58H46ZM66 54H75V58H66Z" />
        <path fill="#566d69" d="M0 52H80V55H0Z" />
        <path fill="#96aaa0" d="M0 52H80V53H0Z" />
      </svg>
      <div className="dcl-payoff-cart" data-dc-featured-resource={featured.id}>
        <DeepClaimResourceIcon resourceId={featured.id} decorative className="dcl-receipt-featured-ore" />
        <svg viewBox="0 0 80 60" shapeRendering="crispEdges" focusable="false">
          <path fill="#172121" d="M19 31H61V38H58V46H22V38H19Z" />
          <path fill="#986339" d="M23 35H57V44H23Z" />
          <path fill="#643f28" d="M23 38H57V39H23ZM23 42H57V43H23Z" />
          <path fill="#b68b53" d="M23 35H57V36H23ZM23 39H57V40H23Z" />
          <path fill="#66726b" d="M20 32H60V35H20ZM26 35H30V44H26ZM50 35H54V44H50Z" />
          <path fill="#b8c4a9" d="M20 32H60V33H20ZM27 36H29V38H27ZM51 36H53V38H51Z" />
          <path fill="#ffc465" d="M38 36H42V38H44V41H42V43H38V41H36V38H38Z" />
          {[30,50].map(x => <g key={x} transform={`translate(${x} 48)`}>
            <path fill="#15201f" d="M-3 -5H3V-3H5V2H3V4H-3V2H-5V-3H-3Z" />
            <path fill="#61756d" d="M-2 -4H2V-2H4V1H2V3H-2V1H-4V-2H-2Z" />
            <path fill="#c2bb8a" d="M-1 -2H1V1H-1Z" />
          </g>)}
          <path className="dcl-payoff-glint" fill="#fff2ad" d="M24 15H26V21H24ZM22 17H28V19H22ZM55 21H57V29H55ZM52 24H60V26H52ZM49 12H51V14H49ZM21 26H23V28H21Z" />
        </svg>
      </div>
    </div>
    <div className="dcl-payoff-tally">
      {stored && <small>In storage</small>}
      <strong className="dcl-return-quantity">{units.toLocaleString()}<small>{units === 1 ? 'unit' : 'units'}{stored ? '' : ' awaiting storage'}</small></strong>
      <span>Sale value <b>{resourceSaleValue(resources).toLocaleString()} cr</b></span>
    </div>
  </div>;
}
