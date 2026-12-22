import Destinations from '../components/landing/Destinations'
import Featured from '../components/landing/Featured'
import FinalCta from '../components/landing/FinalCta'
import HostInvite from '../components/landing/HostInvite'
import HeroSearch from '../components/landing/HeroSearch'
import IntroCurtain from '../components/landing/IntroCurtain'
import MeetDuc from '../components/landing/MeetDuc'
import QuoteBand from '../components/landing/QuoteBand'
import Steps from '../components/landing/Steps'
import TrustStrip from '../components/landing/TrustStrip'
import WaveDivider from '../components/landing/WaveDivider'

/** Landing page: search first, then a short story — where to go, favourites, meet Đức, how booking works. */
export default function HomePage() {
  return (
    <>
      <IntroCurtain />
      <HeroSearch />
      <TrustStrip />
      <Destinations />
      <WaveDivider />
      <Featured />
      <MeetDuc />
      <QuoteBand />
      <Steps />
      <HostInvite />
      <FinalCta />
    </>
  )
}
