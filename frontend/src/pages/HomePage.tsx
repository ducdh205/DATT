import Destinations from '../components/landing/Destinations'
import Featured from '../components/landing/Featured'
import FinalCta from '../components/landing/FinalCta'
import HeroSearch from '../components/landing/HeroSearch'
import MeetDuc from '../components/landing/MeetDuc'
import Steps from '../components/landing/Steps'

/** Landing page: search first, then a short story — where to go, meet Đức, how booking works, favourites. */
export default function HomePage() {
  return (
    <>
      <HeroSearch />
      <Destinations />
      <MeetDuc />
      <Steps />
      <Featured />
      <FinalCta />
    </>
  )
}
